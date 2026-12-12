"use client";

// Doctor report (CLAUDE.md section 10): one A4 page, English, printable.
// Summary counts first, her questions for the doctor, a day-by-day grid (standard symptom names),
// warnings, missed doses with her own words. No grades, scores, interpretation or advice.
// Share on WhatsApp: the same facts as text (a village has WhatsApp, not a printer).

import { useEffect, useState } from "react";
import Link from "next/link";
import qrcode from "qrcode-generator";
import {
  clearQuestions,
  loadCheckIns,
  loadDoctorNotes,
  loadPrescriptions,
  loadProfile,
  loadQuestions,
  loadWarnings,
  type Prescription,
  type Profile,
} from "@/lib/storage";
import { buildReport, reportText, type Report } from "@/lib/report";
import { doctorLink, type SharePayload } from "@/lib/share";
import { FEATURES } from "@/lib/features";
import { hiUi } from "@/lib/strings/hi";
import { patientTermEn, ui } from "@/lib/strings/en";
import { stopSpeaking } from "@/lib/speech";
import { InlineLine } from "../HindiLine";
import ReportView from "../ReportView";

export default function ReportPage() {
  const [data, setData] = useState<{ profile: Profile | null; report: Report; prescriptions: Prescription[] } | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [doctorShare, setDoctorShare] = useState<{ link: string; qr: string } | null>(null);

  const load = () =>
    setData({
      profile: loadProfile(),
      // Doctor's instructions are hidden for now (lib/features.ts): kept out of the report, its printout,
      // the WhatsApp text and the doctor QR link.
      report: buildReport(loadCheckIns(), loadWarnings(), loadQuestions(), FEATURES.doctorNotes ? loadDoctorNotes() : []),
      prescriptions: loadPrescriptions(), // on this page and its printout only — too big for the QR link
    });

  // localStorage only exists in the browser, so read it after the first render.
  useEffect(() => {
    stopSpeaking();
    load();
  }, []);

  if (!data) return null;
  const { profile, report, prescriptions } = data;
  const patient = profile ? `${patientTermEn(profile.patientTerm)} (${profile.patientTerm})` : "—";

  const share = async () => {
    const text = reportText(report, profile, patient);
    // Phones: the share sheet (WhatsApp is one tap away). Elsewhere: WhatsApp directly (app or WhatsApp Web).
    const nav = navigator as Navigator & { share?: (d: { title?: string; text?: string }) => Promise<void> };
    if (nav.share && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
      try {
        await nav.share({ title: "MANJU report", text });
        return;
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return; // she closed the share sheet
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(reportText(report, profile, patient));
      setShareNote("Copied. Paste it into WhatsApp or SMS.");
    } catch {
      setShareNote("Could not copy on this browser.");
    }
  };

  const visitDone = () => {
    if (!window.confirm("Doctor visit done? This clears her questions from the report.")) return;
    clearQuestions();
    load();
  };

  // "Doctor: open on your phone" — the report travels inside the link's #hash (no server).
  // Show a QR the doctor scans with their phone camera; the report opens on their device.
  // On a phone, "Share link" / "Copy link" send the same link remotely (WhatsApp etc.).
  const doctorView = async () => {
    setShareNote(null);
    try {
      const payload: SharePayload = {
        v: 1,
        patient,
        caregiverName: profile?.caregiverName ?? "",
        hospitalName: profile?.hospitalName ?? "",
        report,
      };
      const link = await doctorLink(window.location.origin, payload);
      let qr = "";
      try {
        const code = qrcode(0, "L"); // auto-size, low error-correction = fits the most data
        code.addData(link);
        code.make();
        qr = code.createDataURL(4, 4);
      } catch {
        qr = ""; // report too long for a QR; the panel still offers the link
      }
      setDoctorShare({ link, qr });
    } catch {
      setShareNote("Could not create the doctor link on this browser.");
    }
  };

  const copyDoctorLink = async () => {
    if (!doctorShare) return;
    try {
      await navigator.clipboard.writeText(doctorShare.link);
      setShareNote("Doctor link copied.");
    } catch {
      setShareNote("Could not copy on this browser.");
    }
  };

  const shareDoctorLink = async () => {
    if (!doctorShare) return;
    const nav = navigator as Navigator & { share?: (d: { title?: string; url?: string }) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({ title: "MANJU report for the doctor", url: doctorShare.link });
        return;
      } catch (e) {
        if (e instanceof Error && e.name === "AbortError") return; // closed the share sheet
      }
    }
    await copyDoctorLink();
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 to-paper pb-10 print:min-h-0 print:bg-white print:bg-none print:pb-0">
      {/* Screen only: back, listen (for her), and share / print / copy (for the family). */}
      <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 pt-4 print:hidden">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="press flex min-h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-white px-4 text-lg font-bold shadow-sm ring-1 ring-black/10"
          >
            <span aria-hidden="true">←</span>
            <InlineLine hi={hiUi.back} en={ui.back} />
          </Link>
          <p className="ml-auto flex min-w-0 items-center gap-2 text-base font-bold text-brand">
            <span aria-hidden="true">📋</span>
            <span className="truncate">
              <InlineLine hi={hiUi.reportButton} en={ui.reportButton} />
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={doctorView}
          lang="en"
          className="press flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-brand px-3 text-center text-base font-bold leading-tight text-white"
        >
          <span className="text-2xl" aria-hidden="true">📱</span>
          {ui.doctorView}
        </button>

        <div className="grid grid-cols-3 gap-2" lang="en">
          <button
            type="button"
            onClick={share}
            className="press flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl bg-green-700 px-2 text-center text-sm font-bold leading-tight text-white"
          >
            <WhatsAppIcon /> {ui.shareWhatsApp}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="press flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl bg-white px-2 text-center text-sm font-bold leading-tight text-ink ring-1 ring-black/10"
          >
            <span className="text-2xl" aria-hidden="true">
              🖨️
            </span>
            {ui.printButton}
          </button>
          <button
            type="button"
            onClick={copy}
            className="press flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl bg-white px-2 text-center text-sm font-bold leading-tight text-ink ring-1 ring-black/10"
          >
            <span className="text-2xl" aria-hidden="true">
              📄
            </span>
            {ui.copyText}
          </button>
        </div>
        {shareNote ? (
          <p className="text-center text-base text-gray-700" role="status">
            {shareNote}
          </p>
        ) : null}
      </div>

      {doctorShare ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 print:hidden"
          lang="en"
          role="dialog"
          aria-modal="true"
          onClick={() => setDoctorShare(null)}
        >
          <div
            className="max-h-full w-full max-w-sm overflow-auto rounded-3xl bg-white p-5 text-center shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-xl font-bold">Show this to the doctor</h2>
            <p className="mt-1 text-sm text-gray-600">
              The doctor scans it with their phone camera — the report opens on their phone. Nothing is saved on any
              server.
            </p>
            {doctorShare.qr ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={doctorShare.qr}
                alt="QR code for the doctor to scan"
                className="mx-auto mt-3 h-64 w-64 [image-rendering:pixelated]"
              />
            ) : (
              <p className="mt-3 text-sm text-red-700">
                This report is too long for a QR. Please send the link instead.
              </p>
            )}
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={shareDoctorLink}
                className="press min-h-12 flex-1 rounded-xl bg-brand text-base font-bold text-white"
              >
                Share link
              </button>
              <button
                type="button"
                onClick={copyDoctorLink}
                className="press min-h-12 flex-1 rounded-xl bg-white text-base font-bold ring-1 ring-black/10"
              >
                Copy link
              </button>
            </div>
            <button
              type="button"
              onClick={() => setDoctorShare(null)}
              className="press mt-2 min-h-12 w-full rounded-xl text-base font-bold text-gray-600"
            >
              Close
            </button>
            {shareNote ? (
              <p className="mt-2 text-sm text-gray-700" role="status">
                {shareNote}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      <ReportView report={report} patient={patient} profile={profile} onVisitDone={visitDone} />

      {prescriptions.length > 0 ? (
        // Photos of the prescription / pharmacy bill, as the family took them. Not read or interpreted.
        <section lang="en" className="mx-auto mt-4 max-w-3xl px-4 print:mt-2 print:max-w-none print:break-inside-avoid print:px-0">
          <div className="rounded-2xl bg-white p-4 ring-1 ring-black/10 print:rounded-none print:p-2 print:ring-gray-400">
            <h2 className="font-bold">Prescription / pharmacy bill — photos taken by the family</h2>
            <div className="mt-2 flex flex-wrap gap-3">
              {prescriptions.map((p) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img key={p.id} src={p.image} alt="Prescription photo" className="max-h-72 rounded-lg ring-1 ring-black/10 print:max-h-60" />
              ))}
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}

function WhatsAppIcon() {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.4-.3z" />
    </svg>
  );
}
