"use client";

// Doctor view (read-only). The caregiver's phone makes a link that carries the report in its #hash;
// the doctor scans the QR or taps the link and the report opens here, on the doctor's own device.
// Nothing is read from or written to storage, and the #hash never goes to any server.

import { useEffect, useState } from "react";
import ReportView from "../ReportView";
import { decodeShare, type SharePayload } from "@/lib/share";
import type { Profile } from "@/lib/storage";

type State = { kind: "loading" } | { kind: "empty" } | { kind: "bad" } | { kind: "ok"; payload: SharePayload };

export default function DoctorPage() {
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    const code = window.location.hash.replace(/^#/, "");
    if (!code) {
      setState({ kind: "empty" });
      return;
    }
    let live = true;
    decodeShare(code).then((payload) => {
      if (!live) return;
      setState(payload ? { kind: "ok", payload } : { kind: "bad" });
    });
    return () => {
      live = false;
    };
  }, []);

  if (state.kind === "loading") return null;

  if (state.kind !== "ok") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-100 p-6 text-center">
        <div className="max-w-md">
          <h1 className="text-2xl font-bold">MANJU — doctor view</h1>
          <p className="mt-3 text-lg text-gray-700">
            {state.kind === "empty"
              ? "This page opens a caregiver's report. Scan the QR on the caregiver's phone, or open the link they shared."
              : "This report link could not be read. Please ask the caregiver to show the QR again or re-send the link."}
          </p>
        </div>
      </div>
    );
  }

  const { payload } = state;
  const profile: Profile = {
    caregiverName: payload.caregiverName,
    patientTerm: "",
    patientGender: "f",
    hospitalName: payload.hospitalName,
    hospitalPhone: "",
    isDemo: payload.report.isDemo,
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 to-paper pb-10 print:min-h-0 print:bg-white print:bg-none print:pb-0">
      <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 pt-4 print:hidden" lang="en">
        <p className="text-sm text-gray-600">Shared from MANJU · read-only</p>
        <button
          type="button"
          onClick={() => window.print()}
          className="press ml-auto flex min-h-12 items-center gap-2 rounded-full bg-white px-4 text-base font-bold shadow-sm ring-1 ring-black/10"
        >
          <span aria-hidden="true">🖨️</span> Print / Save as PDF
        </button>
      </div>
      <ReportView report={payload.report} patient={payload.patient} profile={profile} />
    </div>
  );
}
