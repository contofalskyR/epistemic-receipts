-- render-filter.lua — run by pandoc after the citations are set (scripts/paper/build-manuscript.sh).
--
-- 1. Every format: the settings of the run are taken out of the document's metadata. Pandoc writes metadata
--    into the properties of a Word file, and the path of the citation style is a path on the machine that
--    rendered it; it is no part of the paper.
-- 2. The PDF files only: a name in a code span may break after one of  / _ . - : = ,  so that a long path or
--    column name cannot run into the margin or out of a table cell. LaTeX does not break \texttt text by
--    itself. The characters of the span are not changed, and headings are left as pandoc writes them.

local settings = { 'csl', 'bibliography', 'link-citations', 'citation-style', 'references', 'nocite' }

local special = {
  ['\\'] = '\\textbackslash{}', ['{'] = '\\{', ['}'] = '\\}', ['$'] = '\\$', ['&'] = '\\&',
  ['#'] = '\\#', ['%'] = '\\%', ['_'] = '\\_', ['^'] = '\\^{}', ['~'] = '\\textasciitilde{}',
  ["'"] = '\\textquotesingle{}', ['-'] = '-{}', [' '] = '\\ ',
}
local breakable = { ['/'] = true, ['_'] = true, ['.'] = true, ['-'] = true, [':'] = true, ['='] = true, [','] = true }

local function code(el)
  if not FORMAT:match('latex') then return nil end
  local chars = {}
  for _, c in utf8.codes(el.text) do chars[#chars + 1] = utf8.char(c) end
  local out = {}
  for i, ch in ipairs(chars) do
    out[#out + 1] = special[ch] or ch
    if breakable[ch] and chars[i + 1] and chars[i + 1] ~= ' ' then out[#out + 1] = '\\allowbreak{}' end
  end
  return pandoc.RawInline('latex', '\\texttt{' .. table.concat(out) .. '}')
end

return {
  { Meta = function(meta)
      for _, key in ipairs(settings) do meta[key] = nil end
      return meta
    end },
  { traverse = 'topdown',
    Header = function(el) return el, false end,
    Code = code },
}
