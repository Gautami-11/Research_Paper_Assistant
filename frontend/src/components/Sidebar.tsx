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
}

export default function Sidebar({
  user,
  chats,
  selectedChatId,
  onSelectChat,
  onNewChat,
  onDeleteChat,
  onLogout,
}: SidebarProps) {
  return (
    <div className="w-64 bg-gray-900 text-white h-screen flex flex-col">

      {/* App Title */}
      <div className="p-5 border-b border-gray-700">
        <h1 className="text-lg font-bold text-white tracking-tight">
          📄 Research Assistant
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
        {chats.length === 0 ? (
          <p className="text-gray-500 text-xs text-center mt-6">
            No chats yet. Upload a paper to start!
          </p>
        ) : (
          chats.map((chat) => (
            <div
              key={chat.id}
              onClick={() => onSelectChat(chat.id)}
              className={`cursor-pointer px-3 py-2 rounded-lg text-sm transition-colors duration-150 flex items-center justify-between group ${
                chat.id === selectedChatId
                  ? "bg-indigo-600 text-white"
                  : "text-gray-300 hover:bg-gray-700"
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
                className={`opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-red-500 hover:text-white ${
                  chat.id === selectedChatId ? "text-indigo-200" : "text-gray-400"
                }`}
                title="Delete chat"
              >
                🗑️
              </button>
            </div>
          ))
        )}
      </div>

      {/* User Profile + Logout */}
      <div className="p-4 border-t border-gray-700 flex items-center gap-3">
        {user.picture && (
          <img
            src={user.picture}
            alt={user.name}
            className="w-8 h-8 rounded-full"
          />
        )}
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white truncate">{user.name}</p>
          <p className="text-xs text-gray-400 truncate">{user.email}</p>
        </div>
        <button
          onClick={onLogout}
          title="Sign out"
          className="text-gray-400 hover:text-red-400 transition-colors duration-150 text-xs shrink-0"
        >
          ⏻
        </button>
      </div>

    </div>
  );
}