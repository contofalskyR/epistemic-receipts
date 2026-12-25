The manuscript as LaTeX for the standard article class.

manuscript.tex   the text, section by section. Its preamble is the author's, line for line, with one line added:
                 \input{numbers}. Nothing in the body needs a package that this preamble does not load, so a
                 section can be copied into a project that has the preamble and reads numbers.tex.
numbers.tex      every number of the text: the text says \fignum{key}, this file says what the key prints.
                 Written by a script from the table of figures. Do not edit it by hand.
references.bib   the reference list.
figures/         the four figures, as drawn by their scripts (PNG, 600 dots per inch).

On Overleaf: upload numbers.tex, references.bib and the folder figures/ to the project, add the line
\input{numbers} to its preamble, and copy the sections out of manuscript.tex. A comment line of equal signs
stands above each section. Compile with pdfLaTeX. manuscript.tex also compiles as it is.

The author's Overleaf project is the source of truth for the prose. The scripts of the repository write
numbers.tex, references.bib and the figure files again when a figure of the release or a reference changes, and
they do not write manuscript.tex again.

Tables are table floats with a tabular: each cell starts with \raggedright or \raggedleft and each row ends
with \tabularnewline, because the preamble loads no package for other columns. A table too long for a page is
set in parts, the later ones under a line such as "Table 4 (continued)". The two examples of code are verbatim
blocks; a straight quotation mark in them prints as a curly one unless the preamble loads the package upquote.
A figure is printed no higher than half the height of the text, so that it and its legend stand on one page.

The reference list as the style unsrtnat prints it:
- The kinds of entry in references.bib are article, inproceedings, unpublished, dataset, report and online. The
  style does not know the last three and prints such an entry as it prints the kind misc: authors, title, year,
  address and note, without the publisher, the version or the day the address was read. BibTeX warns of each.
- An article or a paper of a conference prints its DOI and then the same DOI once more as an address.
- A preprint (kind unpublished) prints without the name of its archive, and BibTeX warns that it has no note.
- A reference that the check could not confirm prints its note, "[UNVERIFIED --- Robert to check] ...", in the
  list until the note is taken out of references.bib.

Notes: [ROBERT WRITES] yellow, [PENDING] blue, [UNVERIFIED] orange. A note of a few words stands in the margin; a
longer one stands under its paragraph, because margins of one inch leave a note 18 mm, and todonotes warns of
that width when it is loaded. Delete a \todo when it is done. A line "% DRAFT: agent" above a paragraph says
that the paragraph was drafted by the assistant.
Dates written in words and years standing alone are plain text; every other number is a \fignum, the version
numbers of the dataset and the dates written as 2026-12-25 among them.
