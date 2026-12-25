The manuscript as LaTeX for the Springer Nature class (sn-jnl, option sn-nature).

manuscript.tex   the text. Its prose is the author's from the day of the review packet on.
numbers.tex      every number of the text: the text says \fignum{key}, this file says what the key prints.
                 Written by a script from the table of figures. Do not edit it by hand.
references.bib   the reference list.
figures/         the four figures, as drawn by their scripts (PNG, 600 dots per inch).

The class is not in this folder unless the list of files below names it: sn-jnl.cls and the .bst files
(sn-nature.bst among them) come with the Springer Nature LaTeX template. Two ways to get them beside these files:
  1. On Overleaf: open the template "Springer Nature LaTeX Template" as a new project, upload the files of this
     folder into it (figures as a folder), and set manuscript.tex as the main document (Menu, Main document).
  2. Download the template from Springer Nature, and copy sn-jnl.cls and its .bst files into this folder.
Compile with pdfLaTeX.

What a script writes again, and what it never touches: numbers.tex, references.bib and the figure files are
written again whenever a figure of the release or a reference changes; manuscript.tex is not.
A figure is printed no higher than \erfigheight (set in the first lines of manuscript.tex), so that it and its
legend stand on one page; lower it if a legend runs off the page under the journal's class.
The kinds of entry in references.bib are article, inproceedings, unpublished, dataset, report and online. A
style that does not know one of the last three prints the entry as it prints the kind misc, and BibTeX says so
in a warning: read those entries in the compiled list.

Notes in the margin: [ROBERT WRITES] yellow, [PENDING] blue, [UNVERIFIED] orange. Delete a \todo when it is done.
A line "% DRAFT: agent" above a paragraph says that the paragraph was drafted by the assistant.
Dates written in words and years standing alone are plain text; every other number is a \fignum, the version
numbers of the dataset and the dates written as 2026-12-25 among them.
