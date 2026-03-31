"use client";

import API from "../utils/api";

export default function UploadPDF({ sessionId }: any) {

  const upload = async (file: File) => {

    const formData = new FormData();

    formData.append("file", file);
    formData.append("session_id", sessionId);

    await API.post("/upload", formData);

    alert("PDF uploaded successfully");
  };

  return (

    <input
      type="file"
      accept="application/pdf"
      onChange={(e: any) => upload(e.target.files[0])}
      className="mb-3"
    />

  );
}