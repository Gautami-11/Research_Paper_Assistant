import fitz

def highlight_text(pdf_path,page,text):

    doc=fitz.open(pdf_path)

    page_obj=doc[page-1]

    matches=page_obj.search_for(text)

    for m in matches:

        page_obj.add_highlight_annot(m)

    output="highlighted.pdf"

    doc.save(output)

    return output