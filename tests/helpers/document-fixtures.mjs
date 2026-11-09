import { OfficeParser } from 'officeparser'
import { PDFDocument, StandardFonts } from 'pdf-lib'

export async function documentFixtures(marker = 'OMNIAI_DOC_MARKER_4287') {
  const ast = await OfficeParser.parseOffice(Buffer.from(`# Attachment test\n\nDocument marker ${marker}\n\n| Item | Value |\n|---|---|\n| Revenue | 4287 |`), { fileType: 'md' })
  const documents = []
  for (const extension of ['docx', 'pptx', 'xlsx', 'odt', 'odp', 'ods', 'rtf', 'epub']) {
    const result = await ast.to(extension)
    documents.push({ name: `fixture.${extension}`, extension, bytes: Buffer.from(result.value) })
  }
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  pdf.addPage().drawText(`Document marker ${marker}`, { x: 40, y: 700, size: 16, font })
  documents.push({ name: 'fixture.pdf', extension: 'pdf', bytes: Buffer.from(await pdf.save()) })
  return documents
}
