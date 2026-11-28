import StatusLine from "./StatusLine";

// Session 1 placeholder. The setup → home → listen → readback state machine arrives in later sessions.
export default function Page() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="text-4xl font-bold">MANJU</h1>
      <p className="text-lg text-gray-700">Making A Nurturing Journey Understandable</p>
      <StatusLine />
    </main>
  );
}
