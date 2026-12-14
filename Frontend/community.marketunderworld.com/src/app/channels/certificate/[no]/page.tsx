import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ApiError, channelMarket, type Certificate } from "@/lib/api/channel-market";

export const metadata: Metadata = { title: "Approved seller certificate | Hell Road", robots: { index: false, follow: false } };

export default async function CertificatePage({ params }: { params: Promise<{ no: string }> }) {
  const { no } = await params;
  let cert: Certificate;
  try {
    cert = await channelMarket.certificate(no);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) notFound();
    throw e;
  }
  return (
    <main className="min-h-screen bg-[#050508] px-4 py-24 text-gray-200">
      <div className="mx-auto max-w-xl rounded-2xl border-2 border-green-500/40 p-8 text-center">
        <h1 className="text-2xl font-black text-white">Hell Road approved seller certificate</h1>
        <p className={`mt-3 font-bold ${cert.valid ? "text-green-400" : "text-red-400"}`}>{cert.valid ? "VALID" : "NOT VALID"}</p>
        <p className="mt-6 text-xl font-bold text-white">{cert.displayName}</p>
        <p className="text-gray-400">{cert.country} · Certificate {cert.certificateNo}</p>
        {cert.issuedAt && <p className="text-sm text-gray-500">Issued {new Date(cert.issuedAt).toLocaleDateString("en-IN", { dateStyle: "long" })}</p>}
        {cert.valid && (
          <>
            <p className="mt-6 text-sm text-gray-400">
              {cert.identityVerified
                ? "Hell Road has verified this person's identity and approves them to list accounts on this site."
                : "Hell Road approves this person to list accounts on this site. Their identity has not been verified."}{" "}
              This is not an approval by YouTube or Google.
            </p>
            <Link href={`/channels/${cert.handle}`} className="mt-6 inline-block underline">View this seller&apos;s store</Link>
          </>
        )}
      </div>
    </main>
  );
}
