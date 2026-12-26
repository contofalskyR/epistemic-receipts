# Statements entered on the submission form

<!-- TEMPLATE: agent. The three statements below are Robert's to write (handoff §2). Nothing in this file is
     text of the paper until he has written it. -->

The journal takes these three statements as fields of its submission system and asks that they are **not** put
into the manuscript file (`journal-requirements.md`: "Please do not include the section in the manuscript file
as this may be overwritten or excluded if the system information differs"). The Funding statement and the AI
Declaration are different: they are in `manuscript.md`.

Each section gives what the journal asks for, a frame with blanks, and the facts of this project that bear on
it. A suggested wording, where there is one, is in an HTML comment and is only a suggestion.

## Author contributions (required)

What is asked: what each author did, by initials. A language model cannot be an author and is not credited
here; its use is stated in the AI Declaration and in Methods.

Frame for a sole author:

> R.C. [ROBERT WRITES: what you did, in the verbs that are true: conceived the dataset · designed the schema ·
> wrote and ran the importers · directed and checked the work of the coding assistants · reviewed the data ·
> carried out the label check · wrote the paper].

<!-- suggested, to be cut to what is true: R.C. conceived and designed the dataset, built it with the assistance
     described in the AI Declaration, carried out the validation and wrote the paper. -->

Facts that bear on it:

- Sole authorship stands as of 2026-12-23 (`decisions.md` §1). If that changes after the conversation with the
  advisor, this statement names both authors by initials and the author list, the affiliation line and the
  competing-interests statement change with it.
- The AI Declaration says which parts a language model drafted. This statement should not claim those parts
  as written by hand: 21 of the 5,697 curated trajectories carry a person's review (TRJ-8), and the label check
  is by one annotator (`annotation/guidelines.md` D6).

## Competing interests (required)

What is asked: financial and non-financial interests that could be seen to bear on the work, or a statement
that there are none.

Frame:

> [ROBERT WRITES: "The author declares no competing interests.", or the interests, each in one sentence.]

Facts that bear on it, for him to weigh; none of them is a judgement that an interest exists:

- The repository holds a revenue plan for the site and drafts of a commercial licence that are no longer in
  force (`docs/SCALING.md`, `specs/13-licensing-scaffolding.md`, `legal/`). The release described in the paper
  is CC BY 4.0 and the site's licence page now says so (`decisions.md` 2.10). A plan to earn from a service
  built on the dataset is the kind of interest the form asks about.
- Parts of the dataset were drafted by models of one company, and the paper names it. Any employment, job
  application, grant, credit or consulting tie to that company, or to a provider the paper names for hosting or
  archiving, belongs here if there is one.
- The funders are named in the Funding statement, not here.

## Acknowledgements (optional)

What is asked: people and institutions that helped and are not authors. Funding goes under Funding. A language
model is not acknowledged here.

Frame:

> [ROBERT WRITES: whom you thank and for what, or leave the field empty.]

Facts that bear on it:

- A person is named only with their consent (the advisor, if he is not an author; anyone who read a draft).
- The upstream providers are cited as sources in Methods (Table 1) and in the `pipelines` file. Some ask for a
  citation in a set form (for example V-Dem and Voteview): that is a reference, checked in Build 3, not an
  acknowledgement.
