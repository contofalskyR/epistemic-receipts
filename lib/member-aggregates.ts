import "server-only";
import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { prisma } from "@/lib/prisma";
import { LANDMARK_VOTE_IDS } from "@/lib/landmark";

// The member page's aggregates, cached for a day (docs/VERCEL-HOBBY-LIMITS.md,
// change 6). /members/[memberId] reads ?page=, so it is rendered on every
// request, and until this change each request ran six aggregates over the
// member's votes, the party-unity join, and two more in its sections. None of
// them depends on the page number.
//
// Cache keys are bounded: the page calls these only after isPublicMember()
// (lib/us-votes.ts: a bioguide-shaped id with a vote on a public roll call),
// and that check is not cached, so an unknown or made-up id never writes an
// entry. Values are plain numbers and strings (a bigint or a Date would not
// survive the Data Cache; tests/unit/member-aggregates.test.ts).
//
// None of these calls another unstable_cache function: inside a cached
// function Next bypasses the cache of a nested one, so memberSummary() takes
// the list of doubled roll calls as an argument (sorted by the caller, since
// the arguments are part of the key) rather than reading congressVoteLinks().

const DAY = 86_400;
const TAGS = ["member-aggregates"];

// The landmark list is a file in the repository (data/landmark-rollcalls.json),
// and the Data Cache outlives a deployment. Its fingerprint is part of the key,
// so a deployment that changes the list does not serve figures of the old one.
const LANDMARK_LIST_KEY = createHash("sha256").update(LANDMARK_VOTE_IDS.join(",")).digest("hex").slice(0, 12);

export type MemberSummary = {
  totalVotes: number;
  yeaCount: number;
  nayCount: number;
  chambers: { chamber: string | null; count: number }[];
  parties: { party: string | null; count: number }[];
  /** Votes with the member's party majority / votes where that party had one. */
  unity: { matches: number; decided: number };
};

/** Counts over every roll call of the member. `doubled`: the congress_votes_v1
 *  roll calls that voteview_v1 also holds (congressVoteLinks().doubled, sorted),
 *  left out so that a roll call counts once (LATER §1). */
export const memberSummary = unstable_cache(
  async (memberId: string, doubled: string[]): Promise<MemberSummary> => {
    const counted = { memberId, legislativeVoteId: { notIn: doubled } };
    const [totalVotes, chamberBreakdown, partyMixRaw, yeaCount, nayCount, unityRows] = await Promise.all([
      prisma.memberVote.count({ where: counted }),
      prisma.memberVote.groupBy({ by: ["chamber"], where: counted, _count: { _all: true } }),
      prisma.memberVote.groupBy({ by: ["memberParty"], where: counted, _count: { _all: true } }),
      prisma.memberVote.count({ where: { ...counted, vote: { in: ["Yea", "Yes", "yea", "yes"] } } }),
      prisma.memberVote.count({ where: { ...counted, vote: { in: ["Nay", "No", "nay", "no"] } } }),
      // Party unity: share of decided votes where the member voted with their
      // party majority on the same roll call. One raw aggregation over all of
      // the member's votes and the per-vote party majorities.
      prisma.$queryRaw<{ matches: bigint; decided: bigint }[]>`
        WITH member_votes AS (
          SELECT mv."legislativeVoteId", mv."vote", mv."memberParty"
          FROM "MemberVote" mv
          WHERE mv."memberId" = ${memberId}
            AND mv."legislativeVoteId" <> ALL(${doubled}::text[])
            AND mv."memberParty" IS NOT NULL
            AND (mv."vote" ILIKE 'yea' OR mv."vote" ILIKE 'yes' OR mv."vote" ILIKE 'nay' OR mv."vote" ILIKE 'no')
        ),
        party_majorities AS (
          SELECT
            peer."legislativeVoteId",
            peer."memberParty",
            SUM(CASE WHEN peer."vote" ILIKE 'yea' OR peer."vote" ILIKE 'yes' THEN 1 ELSE 0 END) AS yea,
            SUM(CASE WHEN peer."vote" ILIKE 'nay' OR peer."vote" ILIKE 'no' THEN 1 ELSE 0 END) AS nay
          FROM "MemberVote" peer
          WHERE peer."memberParty" IS NOT NULL
            AND peer."legislativeVoteId" IN (SELECT "legislativeVoteId" FROM member_votes)
          GROUP BY peer."legislativeVoteId", peer."memberParty"
        )
        SELECT
          COUNT(*) FILTER (
            WHERE (
              ((mv."vote" ILIKE 'yea' OR mv."vote" ILIKE 'yes') AND pm.yea > pm.nay)
              OR ((mv."vote" ILIKE 'nay' OR mv."vote" ILIKE 'no') AND pm.nay > pm.yea)
            )
          ) AS matches,
          COUNT(*) FILTER (WHERE pm.yea <> pm.nay) AS decided
        FROM member_votes mv
        JOIN party_majorities pm
          ON pm."legislativeVoteId" = mv."legislativeVoteId"
         AND pm."memberParty" = mv."memberParty"
      `,
    ]);
    return {
      totalVotes,
      yeaCount,
      nayCount,
      chambers: chamberBreakdown.map((r) => ({ chamber: r.chamber, count: r._count._all })),
      parties: partyMixRaw.map((r) => ({ party: r.memberParty, count: r._count._all })),
      unity: {
        matches: unityRows[0] ? Number(unityRows[0].matches) : 0,
        decided: unityRows[0] ? Number(unityRows[0].decided) : 0,
      },
    };
  },
  ["member-summary", "v1"],
  { revalidate: DAY, tags: TAGS },
);

/** Party unity over the landmark roll calls only (LandmarkAnalytics): peers and
 *  majorities are restricted to plain cast votes on the same subset. */
export const memberLandmarkUnity = unstable_cache(
  async (memberId: string): Promise<{ matches: number; decided: number }> => {
    const rows = await prisma.$queryRaw<{ matches: bigint; decided: bigint }[]>`
      WITH member_votes AS (
        SELECT mv."legislativeVoteId", mv."vote", mv."memberParty"
        FROM "MemberVote" mv
        WHERE mv."memberId" = ${memberId}
          AND mv."legislativeVoteId" = ANY(${LANDMARK_VOTE_IDS})
          AND mv."memberParty" IS NOT NULL
          AND mv."vote" IN ('Yea', 'Nay')
      ),
      party_majorities AS (
        SELECT
          peer."legislativeVoteId",
          peer."memberParty",
          COUNT(*) FILTER (WHERE peer."vote" = 'Yea') AS yea,
          COUNT(*) FILTER (WHERE peer."vote" = 'Nay') AS nay
        FROM "MemberVote" peer
        WHERE peer."memberParty" IS NOT NULL
          AND peer."vote" IN ('Yea', 'Nay')
          AND peer."legislativeVoteId" IN (SELECT "legislativeVoteId" FROM member_votes)
        GROUP BY peer."legislativeVoteId", peer."memberParty"
      )
      SELECT
        COUNT(*) FILTER (
          WHERE (mv."vote" = 'Yea' AND pm.yea > pm.nay)
             OR (mv."vote" = 'Nay' AND pm.nay > pm.yea)
        ) AS matches,
        COUNT(*) FILTER (WHERE pm.yea <> pm.nay) AS decided
      FROM member_votes mv
      JOIN party_majorities pm
        ON pm."legislativeVoteId" = mv."legislativeVoteId"
       AND pm."memberParty" = mv."memberParty"
    `;
    return {
      matches: rows[0] ? Number(rows[0].matches) : 0,
      decided: rows[0] ? Number(rows[0].decided) : 0,
    };
  },
  ["member-landmark-unity", "v1", LANDMARK_LIST_KEY],
  { revalidate: DAY, tags: TAGS },
);

export type PeerMedians = { partyMedian: number | null; congressMedian: number | null };

/** Median first-dimension score of a chamber in one Congress, and of one party
 *  in it (IdeologySection). Keyed by values read from the member's own
 *  MemberIdeology row, so the keys are bounded by the rows of that table. */
export const ideologyPeerMedians = unstable_cache(
  async (congress: number, chamber: string, party: string | null): Promise<PeerMedians> => {
    const rows = await prisma.$queryRaw<PeerMedians[]>`
      SELECT
        percentile_cont(0.5) WITHIN GROUP (ORDER BY "nominateDim1")
          FILTER (WHERE "party" = ${party} AND "nominateDim1" IS NOT NULL)
          AS "partyMedian",
        percentile_cont(0.5) WITHIN GROUP (ORDER BY "nominateDim1")
          FILTER (WHERE "nominateDim1" IS NOT NULL)
          AS "congressMedian"
      FROM "MemberIdeology"
      WHERE congress = ${congress}
        AND chamber = ${chamber}
    `;
    const r = rows[0];
    return {
      partyMedian: r?.partyMedian == null ? null : Number(r.partyMedian),
      congressMedian: r?.congressMedian == null ? null : Number(r.congressMedian),
    };
  },
  ["ideology-peer-medians", "v1"],
  { revalidate: DAY, tags: TAGS },
);
