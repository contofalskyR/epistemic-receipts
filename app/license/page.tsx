import type { Metadata } from "next";
import { SITE_URL } from "@/lib/site";

// The data licence is the one the archived release carries on Zenodo (CC BY 4.0); the code licence is the
// LICENSE file at the root of the repository (MIT). This page states both and nothing stricter. It replaced
// the draft "ER-Community-1.0" terms on 2026-12-23 (owner's decision), which contradicted the release.
const ZENODO_DOI = "10.5281/zenodo.23049991"; // concept DOI: resolves to the latest version
const ZENODO_URL = `https://doi.org/${ZENODO_DOI}`;
const CC_BY_URL = "https://creativecommons.org/licenses/by/4.0/";
const CODE_LICENSE_URL = "https://github.com/contofalskyR/epistemic-receipts/blob/main/LICENSE";

export const metadata: Metadata = {
  title: "License — Epistemic Receipts",
  description:
    "The Epistemic Receipts dataset is released under CC BY 4.0 and its code under the MIT License: what that allows, how to attribute and cite, and which upstream terms still apply.",
};

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mb-10 scroll-mt-20">
      <h2 className="text-lg font-semibold text-gray-100 mb-3 border-b border-gray-800 pb-2">{title}</h2>
      {children}
    </section>
  );
}

function Code({ children }: { children: string }) {
  return (
    <pre className="bg-gray-900 border border-gray-700 rounded p-4 text-xs text-gray-300 overflow-x-auto whitespace-pre-wrap">
      {children}
    </pre>
  );
}

function Ext({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} rel="noreferrer" className="underline hover:text-gray-200">
      {children}
    </a>
  );
}

function Mono({ children }: { children: React.ReactNode }) {
  return <code className="bg-gray-800 px-1 rounded">{children}</code>;
}

export default function LicensePage() {
  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-100 mb-2">License</h1>
        <p className="text-gray-400 text-sm">
          The Epistemic Receipts dataset is released under the{" "}
          <strong className="text-gray-300">Creative Commons Attribution 4.0 International</strong> licence (CC BY
          4.0). The code is released under the <strong className="text-gray-300">MIT License</strong>.
        </p>
      </div>

      <Section id="data" title="Data: CC BY 4.0">
        <p className="text-gray-400 text-sm mb-4">
          The licensed work is the archived release of the dataset on Zenodo:{" "}
          <Ext href={ZENODO_URL}>{ZENODO_URL}</Ext>. This site is a browser over the database the release was exported from.
        </p>

        <h3 className="text-sm font-semibold text-gray-200 mb-2">What you can do</h3>
        <ul className="text-sm text-gray-400 space-y-1 mb-4 list-disc list-inside">
          <li>Copy and redistribute the data in any medium or format.</li>
          <li>Adapt the data: transform it, combine it with other data, build on it.</li>
          <li>Do either for any purpose, including commercial use.</li>
        </ul>

        <h3 className="text-sm font-semibold text-gray-200 mb-2">Conditions</h3>
        <ul className="text-sm text-gray-400 space-y-1 mb-4 list-disc list-inside">
          <li>
            <strong className="text-gray-300">Attribution</strong>: give credit, link to the licence, and say
            whether you changed the data. See the <a href="#attribution" className="underline hover:text-gray-200">attribution section</a> below.
          </li>
          <li>
            <strong className="text-gray-300">Upstream terms apply</strong>: some records come from sources whose
            own terms add a condition. See <a href="#upstream" className="underline hover:text-gray-200">upstream terms</a> below.
          </li>
        </ul>

        <p className="text-xs text-gray-500">
          This is a summary. The licence itself is at <Ext href={CC_BY_URL}>{CC_BY_URL}</Ext>.
        </p>
      </Section>

      <Section id="upstream" title="Upstream terms">
        <p className="text-gray-400 text-sm mb-4">
          The dataset is compiled from the public records of many institutions, and those records remain subject to
          their providers&rsquo; terms. In the release every claim says where it stands, in the column{" "}
          <Mono>upstreamLicenceStatus</Mono>:
        </p>
        <ul className="text-sm text-gray-400 space-y-1 mb-4 list-disc list-inside">
          <li><Mono>open</Mono>: the provider&rsquo;s terms allow reuse.</li>
          <li><Mono>nc</Mono>: the records inherit a non-commercial condition from the provider.</li>
          <li><Mono>sa</Mono>: the records inherit a share-alike condition from the provider.</li>
          <li><Mono>unclear</Mono> or <Mono>not_checked</Mono>: the provider&rsquo;s terms are not established.</li>
        </ul>
        <p className="text-gray-400 text-sm mb-4">
          The provider&rsquo;s terms, and the page they were read from, are listed per source in the release&rsquo;s{" "}
          <Mono>pipelines</Mono> file.
        </p>
        <p className="text-gray-400 text-sm">
          <strong className="text-gray-300">Not in the release:</strong> records from sources whose terms do not
          allow redistribution in a compiled dataset (the WHO Global Health Observatory, ICD-11 and the WHO
          Essential Medicines List; FRED; OMIM; the United Nations resolution and treaty collections; Quiver
          congressional-trading data), SIPRI military expenditure data, and Cypriot legislation from CyLaw. This
          site shows records from these sources. CC BY 4.0 does not cover them; each provider&rsquo;s terms apply.
        </p>
      </Section>

      <Section id="attribution" title="Attribution and citation">
        <p className="text-gray-400 text-sm mb-4">
          When you use the data, credit the dataset and link to the licence. Zenodo gives each version of the
          release its own DOI; cite the version you used.
        </p>

        <h3 className="text-sm font-semibold text-gray-200 mb-2">Plain text</h3>
        <Code>{`Data: Epistemic Receipts (R. Contofalsky), ${ZENODO_URL}, licensed under CC BY 4.0.`}</Code>

        <h3 className="text-sm font-semibold text-gray-200 mt-4 mb-2">HTML</h3>
        <Code>{`Data: <a href="${ZENODO_URL}">Epistemic Receipts</a> (R. Contofalsky), <a href="${CC_BY_URL}">CC BY 4.0</a>`}</Code>

        <h3 className="text-sm font-semibold text-gray-200 mt-4 mb-2">BibTeX (the dataset)</h3>
        <Code>{`@misc{epistemic_receipts,
  author    = {Contofalsky, Robert},
  title     = {Epistemic Receipts},
  publisher = {Zenodo},
  doi       = {${ZENODO_DOI}},
  url       = {${ZENODO_URL}},
  note      = {Cite the version you used: Zenodo lists each version with its DOI and year}
}`}</Code>

        <h3 className="text-sm font-semibold text-gray-200 mt-4 mb-2">BibTeX (one claim, as shown on this site)</h3>
        <Code>{`@misc{er_claim,
  title        = {[Claim text]},
  howpublished = {Epistemic Receipts, \\url{${SITE_URL}/claims/[id]}},
  note         = {Accessed: \\today}
}`}</Code>

        <h3 className="text-sm font-semibold text-gray-200 mt-4 mb-2">JSON metadata</h3>
        <Code>{`{
  "source": "Epistemic Receipts",
  "source_url": "${ZENODO_URL}",
  "license": "CC-BY-4.0"
}`}</Code>

        <p className="text-xs text-gray-500 mt-4">
          Claim URLs are stable identifiers. We commit to maintaining them as canonical, permanent links.
        </p>
      </Section>

      <Section id="code" title="Code: MIT License">
        <p className="text-gray-400 text-sm">
          The code that builds the dataset and this site (importers, export, validation, the site itself) is
          released under the MIT License. The licence text is the <Mono>LICENSE</Mono> file at the root of the
          repository: <Ext href={CODE_LICENSE_URL}>{CODE_LICENSE_URL}</Ext>.
        </p>
      </Section>

      <div className="border-t border-gray-800 pt-6 mt-6 text-xs text-gray-600 space-y-1">
        <p>
          <a href="/terms" className="underline hover:text-gray-400">Terms of Service</a>
          {" · "}
          <a href="/privacy" className="underline hover:text-gray-400">Privacy Policy</a>
          {" · "}
          <a href="/corrections" className="underline hover:text-gray-400">Corrections</a>
        </p>
      </div>
    </div>
  );
}
