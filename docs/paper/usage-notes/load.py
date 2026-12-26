# Run in the folder that holds the release files. Needs pandas and pyarrow.
import pandas as pd

# Read only the columns needed: `text` and `metadata` make up most of the file.
cols = ["id", "ingestedBy", "domain", "epistemicAxis",
        "trajectoryT1", "trajectoryT2", "curatedTrajectory", "enrichedTrajectory"]
claims = pd.read_parquet("claims.parquet", columns=cols)

# The trajectory layer: report both counts.
print(len(claims), int(claims.trajectoryT2.sum()), int(claims.trajectoryT1.sum()))

# The counted changes, with the claim they belong to. Rows with a placeholder
# date and rows flagged `unverifiedEnrichment` are not in `trajectoryChange`.
history = pd.read_parquet("status_history.parquet")
changes = history[history.trajectoryChange.notna()].merge(
    claims, left_on="claimId", right_on="id", suffixes=("_row", ""))
print(changes.trajectoryChange.value_counts().to_dict())

# Changes that an importer read from an upstream record: neither flag is set.
upstream = changes[(changes.trajectoryChange == "t1")
                   & ~changes.curatedTrajectory & ~changes.enrichedTrajectory]
print(upstream.claimId.nunique())
