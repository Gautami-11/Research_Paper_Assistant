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

export default function Home() {
  const [user, setUser] = useState<User | null>(null);
  const [chats, setChats] = useState<Chat[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string | null>(null);
  const [appReady, setAppReady] = useState(false);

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
      const res = await API.get("/chats");
      setChats(res.data);
    } catch (err) {
      console.error("Failed to load chats:", err);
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
    } catch (err) {
      console.error("Failed to create chat:", err);
      alert("Could not create a new chat. Please try again.");
    }
  };

  // ── Select a chat and refresh its title in the sidebar ──────────────────
  const handleSelectChat = (chatId: string) => {
    setSelectedChatId(chatId);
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
    } catch (err) {
      console.error("Failed to delete chat:", err);
      alert("Could not delete the chat. Please try again.");
    }
  };

  // ── After uploading a PDF the chat title changes, so refresh the list ────
  const refreshChats = () => {
    loadChats();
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

  // ── Login Screen ──────────────────────────────────────────────────────────
  if (!user) {
    return (
      <div className="login-page">
        {/* Animated background */}
        <div className="login-bg" />
        <div className="login-grid" />

        {/* Floating orbs (inspired by favicon circles) */}
        <div className="login-orb login-orb--purple-1" />
        <div className="login-orb login-orb--purple-2" />
        <div className="login-orb login-orb--blue-1" />
        <div className="login-orb login-orb--gold-1" />
        <div className="login-orb login-orb--gold-2" />
        <div className="login-orb login-orb--gold-3" />

        {/* Sparkle crosses (like favicon + shapes) */}
        <div className="login-sparkle login-sparkle--1">✦</div>
        <div className="login-sparkle login-sparkle--2">✦</div>
        <div className="login-sparkle login-sparkle--3">✦</div>
        <div className="login-sparkle login-sparkle--4">✦</div>

        {/* Login Card */}
        <div className="login-card">
          {/* Icon */}
          <div className="login-icon-wrapper">
            <div className="login-icon-ring" />
            <img src="/favicon.ico" alt="Research Assistant" />
          </div>

          <h1 className="login-title">Research Assistant</h1>
          <p className="login-subtitle">
            Your AI-powered companion for exploring, analyzing, and understanding research papers.
          </p>

          {/* Feature highlights */}
          <div className="login-features">
            <div className="login-feature">
              <div className="login-feature-icon login-feature-icon--purple">🔬</div>
              <span className="login-feature-text">Upload & analyze research papers instantly</span>
            </div>
            <div className="login-feature">
              <div className="login-feature-icon login-feature-icon--blue">💬</div>
              <span className="login-feature-text">Ask questions & get AI-powered answers</span>
            </div>
            <div className="login-feature">
              <div className="login-feature-icon login-feature-icon--gold">📊</div>
              <span className="login-feature-text">Save & organize your research sessions</span>
            </div>
          </div>

          {/* Divider */}
          <div className="login-divider">
            <div className="login-divider-line" />
            <span className="login-divider-text">Get started</span>
            <div className="login-divider-line" />
          </div>

          {/* Google Sign-In */}
          <LoginButton onLogin={handleLogin} />

          <p className="login-footer">
            By signing in, you agree to our Terms of Service.
            <br />Your data is secure and private.
          </p>
        </div>
      </div>
    );
  }

  // ── Main App ──────────────────────────────────────────────────────────────
  return (
    <div className="flex h-screen bg-gray-50">

      <Sidebar
        user={user}
        chats={chats}
        selectedChatId={selectedChatId}
        onSelectChat={handleSelectChat}
        onNewChat={handleNewChat}
        onDeleteChat={handleDeleteChat}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex flex-col">
        {selectedChatId ? (
          <ChatWindow
            key={selectedChatId}
            chatId={selectedChatId}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center text-center text-gray-400 gap-4">
            <div className="text-6xl">📚</div>
            <h2 className="text-xl font-semibold text-gray-600">Select or create a chat</h2>
            <p className="text-sm text-gray-400 max-w-xs">
              Click <strong>+ New Chat</strong> in the sidebar to start a new research session.
            </p>
            <button
              onClick={handleNewChat}
              className="mt-2 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors duration-150"
            >
              + New Chat
            </button>
          </div>
        )}
      </div>

    </div>
  );
}