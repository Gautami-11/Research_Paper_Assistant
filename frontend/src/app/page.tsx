"use client";

import { useEffect, useState } from "react";
import Sidebar from "../components/Sidebar";
import ChatWindow from "../components/ChatWindow";
import LoginButton from "../components/LoginButton";
import API from "../utils/api";

interface User {
  id: string;
  email: string;
  name: string;
  picture: string;
}

interface Chat {
  id: string;
  title: string;
  created_at: string;
}



const FEATURES = [
  {
    color: "purple",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" strokeWidth="2" strokeLinecap="round">
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      </svg>
    ),
    name: "Semantic chat",
    desc: "Ask questions in plain language. Get answers grounded in the actual text with exact page citations.",
  },
  {
    color: "blue",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#60a5fa" strokeWidth="2" strokeLinecap="round">
        <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
      </svg>
    ),
    name: "Deep vector search",
    desc: "Every sentence is indexed as embeddings. Find conceptually related passages even with different wording.",
  },
  {
    color: "emerald",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#34d399" strokeWidth="2" strokeLinecap="round">
        <polyline points="9 11 12 14 22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
    name: "Zero hallucinations",
    desc: "Every claim is anchored to the source document. If it's not in the paper, we say so.",
  },
  {
    color: "amber",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    ),
    name: "Fully private",
    desc: "Processing happens locally. Your papers never leave your device. No cloud uploads, ever.",
  },
  {
    color: "pink",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f472b6" strokeWidth="2" strokeLinecap="round">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
        <polyline points="14 2 14 8 20 8" />
      </svg>
    ),
    name: "Auto summaries",
    desc: "Get structured abstracts, key findings, methodology breakdowns, and limitations at a glance.",
  },
  {
    color: "purple",
    icon: (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#a78bfa" strokeWidth="2" strokeLinecap="round">
        <line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" />
        <line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" />
        <line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" />
      </svg>
    ),
    name: "Multi-paper mode",
    desc: "Compare findings across multiple papers. Spot contradictions, agreements and research gaps.",
  },
];




const featureIconBg: Record<string, string> = {
  purple: "rgba(167,139,250,0.12)",
  blue: "rgba(96,165,250,0.12)",
  emerald: "rgba(52,211,153,0.12)",
  amber: "rgba(251,191,36,0.12)",
  pink: "rgba(244,114,182,0.12)",
}

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [appReady, setAppReady] = useState(false);
  const [homeInput, setHomeInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [loadingChats, setLoadingChats] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
  };

  // ── Restore session on page load ─────────────────────────────────────────
  useEffect(() => {
    const token = localStorage.getItem("access_token");
    const storedUser = localStorage.getItem("user_info");

    if (token && storedUser) {
      try {
        const parsedUser = JSON.parse(storedUser);
        setUser(parsedUser);
        loadChats();
      } catch {
        handleLogout();
      }
    }
    setAppReady(true);
  }, []);

  // ── Load user's chats from backend ───────────────────────────────────────
  const loadChats = async () => {
    try {
      setLoadingChats(true);
      const res = await API.get("/chats");
      setChats(res.data);
      if (res.data.length > 0 && !selectedChatId) {
        setSelectedChatId(res.data[0].id);
      }
    } catch (err) {
      console.error("Failed to load chats:", err);
    } finally {
      setLoadingChats(false);
    }
  };

  // ── Called after Google login succeeds ───────────────────────────────────
  const handleLogin = (loggedInUser: User) => {
    setUser(loggedInUser);
    loadChats();
  };

  // ── Create a new chat session ────────────────────────────────────────────
  const handleNewChat = async () => {
    try {
      const res = await API.post("/chats", { title: "New Chat" });
      const newChat: Chat = res.data;
      setChats((prev) => [newChat, ...prev]);
      setSelectedChatId(newChat.id);
      
      if (typeof window !== 'undefined' && window.innerWidth < 768) {
        setIsSidebarOpen(false);
      }
    } catch (err) {
      console.error("Failed to create chat:", err);
      alert("Could not create a new chat. Please try again.");
    }
  };

  // ── Select a chat and refresh its title in the sidebar ──────────────────
  const handleSelectChat = (chatId: string) => {
    setSelectedChatId(chatId);
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setIsSidebarOpen(false);
    }
  };

  // ── Delete a chat ────────────────────────────────────────────────────────
  const handleDeleteChat = async (chatId: string) => {
    if (!confirm("Are you sure you want to delete this chat?")) return;
    try {
      await API.delete(`/chats/${chatId}`);
      setChats((prev) => prev.filter((c) => c.id !== chatId));
      if (selectedChatId === chatId) {
        setSelectedChatId(null);
      }
      alert("✅ Chat deleted successfully");
    } catch (err) {
      console.error("Failed to delete chat:", err);
      alert("Could not delete the chat. Please try again.");
    }
  };

  // ── After uploading a PDF the chat title changes, so refresh the list ────
  const refreshChats = () => {
    loadChats();
  };

  // ── Home Page PDF Upload ──────────────────────────────────────────────────
  const handleHomeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);

      // 1. Create a new chat for this paper
      const chatRes = await API.post("/chats", {
        title: `Research: ${file.name.replace(".pdf", "")}`
      });
      const newChat: Chat = chatRes.data;

      // 2. Upload the PDF to the new chat
      const formData = new FormData();
      formData.append("file", file);
      formData.append("chat_id", newChat.id);

      await API.post("/upload", formData);

      // 3. Update state and select the chat
      setChats((prev) => [newChat, ...prev]);
      setSelectedChatId(newChat.id);

      alert(`✅ Paper indexed: "${file.name}"`);
    } catch (err) {
      console.error("Home upload failed:", err);
      alert("Failed to static/upload the paper. Please try again.");
    } finally {
      setIsUploading(false);
      // Reset input so the same file can be uploaded again if needed
      e.target.value = "";
    }
  };

  // ── Sign out ─────────────────────────────────────────────────────────────
  const handleLogout = () => {
    localStorage.removeItem("access_token");
    localStorage.removeItem("user_info");
    setUser(null);
    setChats([]);
    setSelectedChatId(null);
  };

  // ── Loading screen ────────────────────────────────────────────────────────
  if (!appReady) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
      </div>
    );
  }

  // ── Landing / Login Screen ────────────────────────────────────────────────
  if (!user) {
    return (
      <div className="relative w-full h-screen overflow-y-auto overflow-x-hidden no-scrollbar font-serif bg-[#0A0118]">
        {/* Animated background restored from original theme */}
        <div className="login-bg" />
        <div className="login-grid" />
        <div className="login-orb login-orb--purple-1" />
        <div className="login-orb login-orb--purple-2" />
        <div className="login-orb login-orb--blue-1" />
        <div className="login-orb login-orb--gold-1" />
        <div className="login-orb login-orb--gold-2" />
        <div className="login-orb login-orb--gold-3" />
        <div className="login-sparkle login-sparkle--1">✦</div>
        <div className="login-sparkle login-sparkle--2">✦</div>
        <div className="login-sparkle login-sparkle--3">✦</div>
        <div className="login-sparkle login-sparkle--4">✦</div>

        {/* Navigation Bar */}
        <nav className="w-full flex items-center justify-between px-8 py-5 fixed top-0 z-50 bg-[#0A0118]/40 backdrop-blur-md border-b border-white/10">
          <div className="flex items-center gap-3 select-none">
            <img src="/favicon.ico" alt="Research Paper Assistant Logo" className="w-6 h-6 object-contain" />
            <span className="text-xl font-medium tracking-tight mt-1 text-white font-sans">Research Paper Assistant</span>
          </div>

          {/* Spacer for center */}
          <div className="hidden md:flex flex-1" />

          <div className="flex items-center gap-6 mt-1">
            <button
              onClick={() => setShowAuthModal(true)}
              className="text-sm font-sans font-medium text-white hover:text-gray-300 transition-colors hidden sm:block"
            >
              Login
            </button>
            <button
              onClick={() => setShowAuthModal(true)}
              className="px-5 py-2 bg-white text-black text-sm font-sans font-bold rounded-lg hover:bg-gray-200 hover:scale-105 active:scale-95 transition-all shadow-md"
            >
              Try Now
            </button>
          </div>
        </nav>

        {/* Hero Section */}
        <div className="w-full min-h-screen flex flex-col items-center justify-start pt-32 pb-12 px-6">
          <div className="max-w-6xl w-full mx-auto outline-none focus:outline-none" tabIndex={-1}>
            {showAuthModal ? (
              <div className="animate-in fade-in zoom-in-95 duration-500 max-w-sm mx-auto text-center mt-12 bg-[#1A1A1A] p-8 rounded-3xl border border-white/5 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.5)] relative">
                <div className="absolute inset-0 bg-gradient-to-b from-purple-500/10 to-transparent rounded-3xl pointer-events-none" />
                <h3 className="text-2xl font-sans font-bold text-white mb-2 relative">Welcome Back</h3>
                <p className="text-gray-400 font-sans text-sm mb-8 relative">Sign in to continue your research sessions.</p>

                <div className="relative">
                  <LoginButton onLogin={handleLogin} />
                </div>

                <button
                  onClick={() => setShowAuthModal(false)}
                  className="mt-8 text-sm text-gray-500 font-sans hover:text-white underline underline-offset-4 transition-colors relative"
                >
                  Return to home
                </button>
              </div>
            ) : (
                <div className="animate-in fade-in slide-in-from-bottom-8 duration-700 flex flex-col items-center mt-4 !outline-none !border-none focus:outline-none" tabIndex={-1}>
                <div className="w-full text-center">
                  <h1 className="text-[3rem] md:text-[4.5rem] font-medium leading-[1.1] mb-6 tracking-tight text-[#E5E5E5]">
                    Stop reading papers
                    <br />

                    Start  <span className="text-[#A855F7] italic">understanding </span><br />
                    <span className="text-white">Instantly with AI.</span>
                  </h1>

                  <p className="text-lg md:text-xl text-gray-300 mb-4 max-w-2xl mx-auto font-sans font-light leading-relaxed">
                    Your AI-powered companion for analyzing, summarizing, and understanding complex research papers.
                  </p>
                </div>


                <div className="flex flex-col md:flex-row gap-10 mt-10 font-sans relative z-10 w-full">
                  <div className="flex flex-col gap-4 flex-1">
                    <div className="p-8 bg-white/5 backdrop-blur-md rounded-3xl border border-white/10 shadow-2xl relative overflow-hidden group flex flex-col">
                      <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 to-blue-500/5 opacity-0 group-hover:opacity-100 transition-opacity duration-700" />

                      <h4 className="text-white font-bold text-xl mb-8 relative z-10 animate-fade-slide-up">
                        How it works
                      </h4>

                      <div className="flex flex-col md:flex-row items-start relative z-10">

                        {/* Step 1 */}
                        <div className="flex md:flex-col items-start md:items-center md:text-center flex-1 gap-4 md:gap-0 animate-fade-in-delay-1">
                          <div
                            className="w-11 h-11 rounded-full bg-purple-500/15 text-purple-400 flex items-center justify-center font-bold border border-purple-500/30 shrink-0 mb-0 md:mb-3.5 transition-transform duration-300 hover:scale-110 hover:text-yellow-100"
                            style={{ boxShadow: '0 0 0 0 rgba(168,85,247,0.3)', animation: 'pulseRing 2.4s ease-in-out infinite 0.8s, fadeSlideUp 0.6s ease forwards 0.25s' }}
                          >1</div>
                          <div>
                            <h5 className="text-white font-semibold text-sm hover:text-yellow-100">Upload Manuscript</h5>
                            <p className="text-gray-400 text-xs mt-1 leading-relaxed hover:text-yellow-100">Securely upload any PDF research paper. Your data remains strictly local and private.</p>
                          </div>
                        </div>

                        {/* Connector 1→2 */}
                        <div className="flex md:items-center md:pt-5 pl-5 md:pl-0 md:w-12 h-7 md:h-auto">
                          <div className="w-px md:w-full h-full md:h-px bg-gradient-to-b md:bg-gradient-to-r from-purple-500/50 to-blue-500/50 origin-top md:origin-left scale-y-0 md:scale-x-0 md:scale-y-100 animate-connector-1" />
                          <div className="w-1.5 h-1.5 rounded-full bg-blue-400/70 shrink-0 self-end md:self-auto animate-dot-pulse" />
                        </div>

                        {/* Step 2 */}
                        <div className="flex md:flex-col items-start md:items-center md:text-center flex-1 gap-4 md:gap-0 animate-fade-in-delay-2">
                          <div
                            className="w-11 h-11 rounded-full bg-blue-500/15 text-blue-400 flex items-center justify-center font-bold border border-blue-500/30 shrink-0 mb-0 md:mb-3.5 hover:text-yellow-100 transition-transform duration-300 hover:scale-110"
                            style={{ boxShadow: '0 0 0 0 rgba(96,165,250,0.3)', animation: 'pulseRing 2.4s ease-in-out infinite 1.4s, fadeSlideUp 0.6s ease forwards 0.45s' }}
                          >2</div>
                          <div>
                            <h5 className="text-white font-semibold text-sm hover:text-yellow-100">AI Indexing</h5>
                            <p className="text-gray-400 text-xs mt-1 leading-relaxed hover:text-yellow-100">Our system parses the paper, creating vast vector embeddings for deep semantic search.</p>
                          </div>
                        </div>

                        {/* Connector 2→3 */}
                        <div className="flex md:items-center md:pt-5 pl-5 md:pl-0 md:w-12 h-7 md:h-auto">
                          <div className="w-px md:w-full h-full md:h-px bg-gradient-to-b md:bg-gradient-to-r from-blue-500/50 to-yellow-400/50 origin-top md:origin-left scale-y-0 md:scale-x-0 md:scale-y-100 animate-connector-2" />
                          <div className="w-1.5 h-1.5 rounded-full bg-yellow-400/70 shrink-0 self-end md:self-auto animate-dot-pulse [animation-delay:0.9s]" />
                        </div>

                        {/* Step 3 */}
                        <div className="flex md:flex-col items-start md:items-center  md:text-center flex-1 gap-4 md:gap-0 animate-fade-in-delay-3">
                          <div
                            className="w-11 h-11 rounded-full bg-yellow-400/15 text-yellow-400 flex items-center hover:text-yellow-100 justify-center font-bold border border-yellow-400/30 shrink-0 mb-0 md:mb-3.5 transition-transform duration-300 hover:scale-110"
                            style={{ boxShadow: '0 0 0 0 rgba(233,195,73,0.3)', animation: 'pulseRing 2.4s ease-in-out infinite 2s, fadeSlideUp 0.6s ease forwards 0.65s' }}
                          >3</div>
                          <div>
                            <h5 className="text-white font-semibold text-sm hover:text-yellow-100">Chat & Discover</h5>
                            <p className="text-gray-400 text-xs mt-1 leading-relaxed hover:text-yellow-100">Ask complex questions and get accurate answers with exact citations from the source text.</p>
                          </div>
                        </div>

                      </div>
                    </div>


                  </div>


                </div>


        {/* Button below the card */}
        <div className="w-full flex justify-center my-12 relative z-10">
          <button
            onClick={() => setShowAuthModal(true)}
            className="text-[13px] font-bold text-white px-10 py-4 rounded-xl border border-white/10 cursor-pointer transition-all duration-200 hover:-translate-y-0.5 outline-none focus:outline-none"
            style={{
              background: "#101010ff",
              boxShadow: "0 0 42px rgba(248, 248, 248, 0.85)",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 0 88px rgba(241, 164, 192, 0.99)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLButtonElement).style.boxShadow = "0 0 48px rgba(122, 194, 214, 0.35)";
            }}>
            Start Your First Session
          </button>
        </div>



        {/* ── FEATURES ─────────────────────────────────────── */}
        <section className="px-8 md:px-16 py-20 max-w-5xl mx-auto relative z-10">
          <div className="text-[11px] font-bold tracking-[1px] text-violet-400 uppercase mb-3">Features</div>
          <h2 className="text-[clamp(24px,4vw,38px)] font-extrabold tracking-[-0.8px] mb-12 text-white">
            Everything researchers need
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURES.map((f) => (
              <div
                key={f.name}
                className="rounded-2xl p-6 border border-white/[0.07] cursor-default transition-all duration-300 hover:-translate-y-1 group"
                style={{ background: "rgba(255,255,255,0.03)" }}
                onMouseEnter={(e) => {
                  (e.currentTarget as HTMLDivElement).style.background = "rgba(255,255,255,0.05)";
                  (e.currentTarget as HTMLDivElement).style.borderColor = "rgba(167,139,250,0.25)";
                }}
                onMouseLeave={(e) => {
                  (e.currentTarget as HTMLDivElement).style.background = "rgba(255,255,255,0.03)";
                  (e.currentTarget as HTMLDivElement).style.borderColor = "rgba(255,255,255,0.07)";
                }}
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center mb-4"
                  style={{ background: featureIconBg[f.color] }}
                >
                  {f.icon}
                </div>
                <div className="text-[14px] font-bold text-white mb-1.5">{f.name}</div>
                <div className="text-[12px] text-white/38 leading-[1.65]">{f.desc}</div>
              </div>
            ))}
          </div>
        </section>


              </div>





            )}
          </div>
        </div>


      </div>
    );
  }

  // ── Main App ──────────────────────────────────────────────────────────────
  return (
    <div className="flex h-screen bg-gray-50 relative overflow-hidden" style={{ background: 'var(--bg-dark)' }}>
      {/* Persistent Login-themed decorative elements */}
      <div className="login-bg" />
      <div className="login-grid" />
      <div className="login-orb login-orb--purple-1" />
      <div className="login-orb login-orb--blue-1" />
      <div className="login-orb login-orb--gold-1" />
      <div className="login-sparkle login-sparkle--1">✦</div>
      
      {/* Sidebar Backdrop - mobile only */}
      <div 
        className={`sidebar-backdrop ${isSidebarOpen ? 'visible' : ''}`}
        onClick={() => setIsSidebarOpen(false)}
      />

      {/* Sidebar Wrapper - always show if logged in, but toggle width */}
      <div className={`sidebar-wrapper ${isSidebarOpen ? 'w-64' : 'w-0'}`}>
        <Sidebar
          user={user}
          chats={chats}
          selectedChatId={selectedChatId}
          onSelectChat={handleSelectChat}
          onNewChat={handleNewChat}
          onDeleteChat={handleDeleteChat}
          onLogout={handleLogout}
          isLoading={loadingChats}
        />
      </div>

      {/* Sidebar Toggle Button - distinct between open/closed states */}
      {!isSidebarOpen && (
        <button
          onClick={() => setIsSidebarOpen(true)}
          className="sidebar-toggle-btn sidebar-toggle-btn--closed"
          style={{
            left: '20px',
            backgroundColor: '#ffffff',
            color: '#374151',
            border: '1px solid #e5e5e5',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)'
          }}
          title="Open Sidebar"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      )}

      {isSidebarOpen && (
        <button
          onClick={() => setIsSidebarOpen(false)}
          className="sidebar-toggle-btn sidebar-toggle-btn--open"
          style={{
            left: '220px',
            backgroundColor: '#ffffff',
            color: '#374151',
            border: '1px solid #e5e5e5',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.15)',
            zIndex: 110
          }}
          title="Close Sidebar"
        >
          <svg className="w-5 h-5 font-bold" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}

      <div className="flex-1 flex flex-col relative">
        {selectedChatId ? (
          <ChatWindow
            key={selectedChatId}
            chatId={selectedChatId}
            chats={chats}
            userName={user.name.split(" ")[0]}
            greeting={getGreeting()}
            onBack={() => setSelectedChatId(null)}
            isSidebarOpen={isSidebarOpen}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center px-6 animate-in fade-in duration-700">
            <div className="text-center max-w-2xl transform -translate-y-8">
              <h1 className="home-greeting !mb-4 !text-3xl md:!text-5xl lg:!text-6xl text-white">
                {getGreeting()}, {user.name.split(" ")[0]}
              </h1>
              <p className="text-gray-400 text-base md:text-lg lg:text-xl font-light mb-10 md:mb-12">
                Welcome to your research workspace. Select an existing session from the sidebar or start a new one to begin analyzing your papers.
              </p>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-left">
                <div className="p-4 bg-white/5 border border-white/10 rounded-2xl">
                  <h3 className="text-white font-bold text-sm mb-1">New Research</h3>
                  <p className="text-xs text-gray-500">Pick "New Chat" in the sidebar to start indexing a new paper.</p>
                </div>
                <div className="p-4 bg-white/5 border border-white/10 rounded-2xl">
                  <h3 className="text-white font-bold text-sm mb-1">Quick Access</h3>
                  <p className="text-xs text-gray-500">All your previous research sessions are saved in the sidebar for easy retrieval.</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

    </div>
  );
}