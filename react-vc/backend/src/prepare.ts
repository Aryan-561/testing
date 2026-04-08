import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";

export const resumeText = async () => {

    const loader = new PDFLoader('./public/resume.pdf', {splitPages:true});
    const docs = await loader.load();
    console.log(docs[0]?.pageContent);
    return docs[0]?.pageContent || "";
}