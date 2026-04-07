"use client";

import { useState, useEffect, useRef } from "react";
import API from "../utils/api";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface Chat {
  id: string;
  title: string;
}

interface ChatWindowProps {
  chatId: string;
  chats: Chat[];
  userName?: string;
  greeting?: string;
  onBack?: () => void;
  isSidebarOpen?: boolean;
}

export default function ChatWindow({ chatId, chats, userName, greeting, onBack, isSidebarOpen }: ChatWindowProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [pdfIndexed, setPdfIndexed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  // Load message history whenever chat changes
  useEffect(() => {
    if (!chatId) return;
    setMessages([]);
    setLoadingHistory(true);

    API.get(`/chats/${chatId}/messages`)
      .then((res) => {
        setMessages(res.data);
        // Check if the current chat is a "Research" chat (meaning it likely has a PDF)
        const currentChat = chats.find(c => c.id === chatId);
        if (currentChat?.title?.startsWith("Research: ")) {
          setPdfIndexed(true);
        } else {
          setPdfIndexed(false);
        }
      })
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
      await API.post("/upload", formData);
      alert("✅ Paper uploaded successfully");
      setFile(null);
      setPdfIndexed(true);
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

  const currentChat = chats.find(c => c.id === chatId);

  return (
    <div className="flex flex-col h-screen flex-1 bg-transparent relative">
      {/* Premium Header with Title */}
      <div className="h-16 px-6 border-b border-white border-opacity-[0.05] flex items-center justify-between backdrop-blur-md sticky top-0 z-20">
        <div className="flex items-center gap-4 overflow-hidden">
          {!isSidebarOpen && (
            <button 
              onClick={onBack}
              className="p-2 text-gray-400 hover:text-white hover:bg-white/5 rounded-xl transition-all shrink-0"
              title="Hide Chat"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
          )}
          <div className="flex flex-col overflow-hidden">
            <h2 className="text-sm font-bold text-white tracking-tight truncate">
              {currentChat?.title || "New Chat"}
            </h2>
            <p className="text-[10px] uppercase tracking-widest text-gray-500 font-bold">Research Session</p>
          </div>
        </div>
        
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-2 h-2 rounded-full bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.5)]" />
          <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Active</span>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto pt-4 px-4 md:px-6 pb-32 max-w-4xl mx-auto w-full space-y-8 no-scrollbar">
        {!loadingHistory && messages.length === 0 && (
          <div className="mt-32 text-center animate-in fade-in slide-in-from-bottom-8 duration-1000">
            <h1 className="home-greeting !mb-4 !text-4xl">
              {greeting}, {userName}
            </h1>
            <p className="text-gray-400 text-sm max-w-md mx-auto mb-8">
              Start your research session by uploading a paper above or asking a question below.
            </p>
          </div>
        )}
        
        {messages.map((msg, index) => (
          <div
            key={index}
            className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
          >
            {msg.role === "assistant" && (
              <div className="flex items-center gap-2 mb-2 ml-1">
                <div className="w-5 h-5 rounded-md bg-purple-900 bg-opacity-40 flex items-center justify-center border border-purple-500 border-opacity-30">
                  <img src="/favicon.ico" className="w-3 h-3" alt="AI" />
                </div>
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">AI Assistant</span>
              </div>
            )}
            
            <div
              className={`max-w-[95%] md:max-w-[85%] px-0 py-0 rounded-2xl text-[15px] leading-relaxed ${
                msg.role === "user"
                  ? "bg-purple-600 text-white px-5 py-3 rounded-tr-sm shadow-xl whitespace-pre-wrap"
                  : "text-gray-200"
              }`}
            >
              {msg.content ? (
                msg.role === "assistant" ? (
                  <ReactMarkdown
                    remarkPlugins={[remarkGfm]}
                    components={{
                      strong: ({ node, ...props }) => <strong className="font-bold text-white" {...props} />,
                      p: ({ node, ...props }) => <p className="mb-4 last:mb-0 leading-relaxed max-w-full" {...props} />,
                      ul: ({ node, ...props }) => <ul className="list-disc pl-5 mb-4 my-2 space-y-2 marker:text-purple-500" {...props} />,
                      ol: ({ node, ...props }) => <ol className="list-decimal pl-5 mb-4 my-2 space-y-2 marker:text-purple-500" {...props} />,
                      li: ({ node, ...props }) => <li className="text-gray-300" {...props} />,
                      h1: ({ node, ...props }) => <h1 className="text-2xl font-bold text-white mt-8 mb-4 border-b border-white/10 pb-2" {...props} />,
                      h2: ({ node, ...props }) => <h2 className="text-xl font-bold text-white mt-6 mb-3 border-b border-white/10 pb-2" {...props} />,
                      h3: ({ node, ...props }) => <h3 className="text-lg font-bold text-white mt-5 mb-2" {...props} />,
                      code: ({ node, ...props }) => <code className="bg-[#1A1A2E] px-1.5 py-0.5 rounded text-sm font-mono text-purple-300 border border-purple-500/20" {...props} />,
                      pre: ({ node, ...props }) => <pre className="bg-[#0b0f19] p-4 rounded-xl overflow-x-auto border border-white/10 my-4 text-sm font-mono no-scrollbar" {...props} />,
                      a: ({ node, ...props }) => <a className="text-blue-400 hover:text-blue-300 underline decoration-blue-400/30 underline-offset-2 transition-colors" target="_blank" rel="noopener noreferrer" {...props} />,
                      blockquote: ({ node, ...props }) => <blockquote className="border-l-4 border-purple-500/50 pl-4 py-1 my-4 bg-purple-500/5 rounded-r cursor-default mx-0" {...props} />,
                      table: ({ node, ...props }) => <div className="overflow-x-auto my-4 rounded-xl border border-white/10"><table className="w-full text-sm text-left" {...props} /></div>,
                      th: ({ node, ...props }) => <th className="px-4 py-3 bg-white/5 border-b border-white/10 font-medium text-white" {...props} />,
                      td: ({ node, ...props }) => <td className="px-4 py-3 border-b border-white/5 text-gray-300" {...props} />,
                    }}
                  >
                    {msg.content}
                  </ReactMarkdown>
                ) : (
                  msg.content
                )
              ) : (
                <div className="flex gap-1.5 p-2 items-center">
                  <div className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:-0.3s]" />
                  <div className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce [animation-delay:-0.15s]" />
                  <div className="w-1.5 h-1.5 bg-gray-500 rounded-full animate-bounce" />
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      {/* Persistent Bottom Chat Input (Claude Style) */}
      <div className="absolute bottom-6 left-0 right-0 px-4 md:px-6 z-10 pointer-events-none">
        <div className="max-w-3xl mx-auto pointer-events-auto">
          <div className="relative group">
            <div className="absolute -inset-1 bg-gradient-to-r from-purple-600/20 to-blue-600/20 rounded-2xl blur opacity-0 group-focus-within:opacity-100 transition duration-500" />
            <div className="relative flex items-end gap-2 bg-[#1A1A1A]/80 backdrop-blur-xl border border-white/10 rounded-2xl p-3 shadow-2xl focus-within:border-purple-500/30 transition-all flex-col">
              {/* Selected File Bubble */}
              {file && (
                <div className="w-full flex items-center justify-between bg-[#2A2A2A] border border-white/10 rounded-xl px-3 py-2 mb-1 animate-in fade-in slide-in-from-top-1 shadow-lg">
                  <div className="flex items-center gap-2 overflow-hidden">
                    <svg className="w-4 h-4 text-red-500 shrink-0" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14h-2V8h2v8zm4 0h-2V8h2v8z" className="hidden"/>
                      <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M7 18V5a2 2 0 012-2h5l5 5v10a2 2 0 01-2 2H9a2 2 0 01-2-2z" />
                    </svg>
                    <span className="text-xs text-white truncate font-semibold">{file.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {!pdfIndexed && (
                      <button 
                        onClick={uploadPDF}
                        disabled={uploading}
                        className="bg-purple-600 hover:bg-purple-700 text-white text-[10px] uppercase font-black px-3 py-1.5 rounded-lg transition-all shadow-md active:scale-95"
                      >
                        {uploading ? "Uploading..." : "Upload"}
                      </button>
                    )}
                    <button 
                      onClick={() => setFile(null)}
                      className="text-gray-400 hover:text-white p-1 transition-colors"
                    >
                      ✕
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-end w-full gap-2">
                <label className="p-2 text-gray-500 hover:text-purple-400 transition-colors cursor-pointer">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                  </svg>
                  <input
                    type="file"
                    accept="application/pdf"
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
                
                <textarea
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      sendMessage();
                    }
                  }}
                  placeholder={file && !pdfIndexed ? "Click 'Upload' to process your paper..." : "Ask anything..."}
                  disabled={loading}
                  rows={1}
                  className="flex-1 bg-transparent text-white border-none focus:ring-0 text-[16px] md:text-sm py-2 resize-none max-h-32 min-h-[44px] placeholder:text-gray-600"
                />
                
                <div className="flex items-center gap-1">
                  <button
                    onClick={sendMessage}
                    disabled={loading || !input.trim()}
                    className={`p-2 rounded-xl transition-all ${
                      input.trim() 
                        ? "bg-purple-600 text-white shadow-lg shadow-purple-500/20" 
                        : "bg-white/5 text-gray-600"
                    }`}
                  >
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                      <path d="M10.894 2.553a1 1 0 00-1.788 0l-7 14a1 1 0 001.169 1.409l5-1.429A1 1 0 009 15.571V11a1 1 0 112 0v4.571a1 1 0 00.725.962l5 1.428a1 1 0 001.17-1.408l-7-14z" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
