export default function MessageBubble({ role, content }: any) {

  const user = role === "user";

  return (

    <div className={`my-3 flex ${user ? "justify-end" : "justify-start"}`}>

      <div
        className={`max-w-xl p-3 rounded-lg ${
          user
            ? "bg-blue-600 text-white"
            : "bg-gray-200 text-black"
        }`}
      >
        {content}
      </div>

    </div>

  );
}