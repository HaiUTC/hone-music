import Link from "next/link";

export default function AuthDone({ title, text }: { title: string; text: string }) {
  return (
    <div className="w-full max-w-sm space-y-4 rounded-lg bg-zinc-900 p-8 text-center">
      <h1 className="text-2xl font-bold text-green-400">{title}</h1>
      <p className="text-zinc-300">{text}</p>
      <Link href="/login" className="inline-block rounded-full bg-green-500 px-6 py-2 font-bold text-black">Log in</Link>
    </div>
  );
}
