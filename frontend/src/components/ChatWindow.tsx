"use client";

import { useState, useEffect, useRef } from "react";
import API from "../utils/api";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface ChatWindowProps {
  chatId: string;
}

export default function ChatWindow({ chatId }: ChatWindowProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Load message history whenever chat changes
  useEffect(() => {
    if (!chatId) return;
    setMessages([]);
    setLoadingHistory(true);

    API.get(`/chats/${chatId}/messages`)
      .then((res) => setMessages(res.data))
      .catch(console.error)
      .finally(() => setLoadingHistory(false));
  }, [chatId]);

  // Auto-scroll to bottom on new messages
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ── PDF Upload ──────────────────────────────────────────────────────────────
  const uploadPDF = async () => {
    if (!file) {
      alert("Please select a PDF file first.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);
    formData.append("chat_id", chatId);

    try {
      setUploading(true);
      const res = await API.post("/upload", formData);
      alert(`✅ Paper indexed: "${res.data.title}"`);
      setFile(null);
    } catch (error) {
      console.error(error);
      alert("Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  // ── Typewriter Effect ───────────────────────────────────────────────────────
  const streamResponse = async (text: string) => {
    let current = "";
    for (let i = 0; i < text.length; i++) {
      await new Promise((res) => setTimeout(res, 8));
      current += text[i];
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = { role: "assistant", content: current };
        return updated;
      });
    }
  };

  // ── Send Message ────────────────────────────────────────────────────────────
  const sendMessage = async () => {
    if (!input.trim() || loading) return;

    const userMessage: Message = { role: "user", content: input };

    // Build history from current messages (exclude the empty assistant placeholder)
    const history = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, userMessage, { role: "assistant", content: "" }]);
    const question = input;
    setInput("");
    setLoading(true);

    try {
      // ✅ Send JSON body matching the AskRequest Pydantic model
      const res = await API.post("/ask", {
        question,        // was "query" sent as a param — now "question" in body
        chat_id: chatId, // was sent as a header — now in body
        history,         // enables follow-up questions
      });

      await streamResponse(res.data.answer);
    } catch (error) {
      console.error(error);
      setMessages((prev) => {
        const updated = [...prev];
        updated[updated.length - 1] = {
          role: "assistant",
          content: "⚠️ Error retrieving response. Please try again.",
        };
        return updated;
      });
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="flex flex-col h-screen flex-1 bg-gray-50">

      {/* Upload Bar */}
      <div className="p-4 border-b bg-white flex gap-3 items-center shadow-sm">
        <label className="flex-1 flex items-center gap-2 cursor-pointer bg-gray-50 border border-dashed border-gray-300 rounded-lg px-3 py-2 hover:bg-gray-100 transition-colors">
          <span className="text-gray-400 text-lg">📎</span>
          <span className="text-sm text-gray-500 truncate">
            {file ? file.name : "Choose a PDF to upload..."}
          </span>
          <input
            type="file"
            accept="application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="hidden"
          />
        </label>
        <button
          onClick={uploadPDF}
          disabled={uploading || !file}
          className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors duration-150"
        >
          {uploading ? "Uploading..." : "Upload PDF"}
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {loadingHistory && (
          <div className="text-center text-gray-400 text-sm mt-4">
            Loading conversation...
          </div>
        )}
        {!loadingHistory && messages.length === 0 && (
          <div className="text-center text-gray-400 text-sm mt-12">
            Upload a PDF and start asking questions about it.
          </div>
        )}
        {messages.map((msg, index) => (
          <div
            key={index}
            className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
          >
            <div
              className={`max-w-2xl px-4 py-3 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
                msg.role === "user"
                  ? "bg-indigo-600 text-white rounded-br-sm"
                  : "bg-white border border-gray-200 text-gray-800 rounded-bl-sm shadow-sm"
              }`}
            >
              {msg.content || (
                <span className="inline-block w-2 h-4 bg-gray-400 rounded animate-pulse" />
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="p-4 border-t bg-white flex gap-3 items-center shadow-sm">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Ask about the research paper... (Enter to send)"
          disabled={loading}
          className="flex-1 border border-gray-200 rounded-xl px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-400 disabled:opacity-50"
        />
        <button
          onClick={sendMessage}
          disabled={loading || !input.trim()}
          className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-5 py-2 rounded-xl text-sm font-semibold transition-colors duration-150"
        >
          {loading ? "..." : "Send"}
        </button>
      </div>

    </div>
  );
}