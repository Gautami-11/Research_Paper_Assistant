"use client";

interface Chat {
  id: string;
  title: string;
  created_at: string;
}

interface User {
  id: string;
  email: string;
  name: string;
  picture: string;
}

interface SidebarProps {
  user: User;
  chats: Chat[];
  selectedChatId: string | null;
  onSelectChat: (chatId: string) => void;
  onNewChat: () => void;
  onDeleteChat: (chatId: string) => void;
  onLogout: () => void;
  isLoading?: boolean;
}

export default function Sidebar({
  user,
  chats,
  selectedChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  onLogout,
  isLoading = false,
}: SidebarProps) {
  return (
    <div className="w-full bg-gray-900 text-white h-screen flex flex-col">

      {/* App Title */}
      <div className="p-5 border-b border-gray-800 flex items-center gap-3">
        <img 
          src="/favicon.ico" 
          alt="Research Assistant" 
          className="w-6 h-6 rounded-md shadow-sm"
        />
        <h1 className="text-lg font-bold text-white tracking-tight">
          Research Assistant
        </h1>
      </div>

      {/* New Chat Button */}
      <div className="p-3">
        <button
          onClick={onNewChat}
          className="w-full bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold py-2 px-3 rounded-lg transition-colors duration-150"
        >
          + New Chat
        </button>
      </div>

      {/* Chat History */}
      <div className="flex-1 overflow-y-auto px-3 space-y-1">
        {isLoading ? (
          <div className="mt-4 px-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="skeleton shimmer-item" />
            ))}
          </div>
        ) : chats.length === 0 ? (
          <p className="text-gray-500 text-xs text-center mt-6">
            No chats yet. Upload a paper to start!
          </p>
        ) : (
          chats.map((chat) => (
            <div
              key={chat.id}
              onClick={() => onSelectChat(chat.id)}
              className={`sidebar-chat-item ${
                chat.id === selectedChatId ? "sidebar-chat-item--active" : ""
              }`}
              title={chat.title}
            >
              <div className="truncate flex-1 pr-2">
                {chat.title || "Untitled Chat"}
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteChat(chat.id);
                }}
                className="chat-delete-btn"
                title="Delete chat"
              >
                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              </button>
            </div>
          ))
        )}
      </div>

      {/* User Profile + Logout */}
      <div className="sidebar-user-card">
        {user.picture && (
          <div className="user-avatar-wrapper">
            <img
              src={user.picture}
              alt={user.name}
              className="w-full h-full object-cover"
            />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-white truncate">{user.name}</p>
          <p className="text-[11px] text-gray-400 truncate opacity-80">{user.email}</p>
        </div>
        <button
          onClick={onLogout}
          title="Sign out"
          className="sidebar-logout-btn"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
        </button>
      </div>

    </div>
  );
}