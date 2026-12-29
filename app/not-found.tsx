import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="card mx-auto mt-10 max-w-lg p-8">
      <h1 className="mb-2 text-2xl">We could not find that page</h1>
      <Link href="/" className="font-semibold text-brand underline">
        Go to campaigns
      </Link>
    </div>
  );
}
