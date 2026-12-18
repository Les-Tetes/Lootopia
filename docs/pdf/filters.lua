-- Pandoc filter of the PDF documents (docs/pdf/build-pdf.sh).
-- Keeps short codes on one line in table cells ("CR-1", "RG-24", "R01"):
-- without it, a narrow column breaks them after the hyphen.

local MAX_CODE_LENGTH = 8

local function mark_short_cells(rows)
  for _, row in ipairs(rows) do
    for _, cell in ipairs(row.cells) do
      local text = pandoc.utils.stringify(cell.contents)
      if #text > 0 and #text <= MAX_CODE_LENGTH and not text:find('%s') then
        cell.attr.classes:insert('nowrap')
      end
    end
  end
end

function Table(table)
  for _, body in ipairs(table.bodies) do
    mark_short_cells(body.body)
  end
  return table
end
