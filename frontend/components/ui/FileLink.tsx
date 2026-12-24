"use client";

import { useState } from "react";

import { getApiErrorMessage } from "@/lib/api/getApiErrorMessage";
import { useOpenFileMutation } from "@/redux/services/filesApi";

/** The temporary address is removed after this time. The opened tab keeps showing the file. */
const KEEP_ADDRESS = 60_000;

type Props = {
  /** Path saved by the API, e.g. "/files/expenses/<id>.pdf". */
  path: string;
  label: string;
};

/** Opens a private file (receipt or supplier invoice) in a new tab. */
export default function FileLink({ path, label }: Props) {
  const [openFile, { isLoading }] = useOpenFileMutation();
  const [error, setError] = useState("");

  async function handleOpen() {
    setError("");
    // The tab is opened right at the click, because browsers block tabs that open later.
    const tab = window.open("", "_blank");

    try {
      const address = await openFile(path).unwrap();
      if (tab) tab.location.href = address;
      else window.location.href = address;
      setTimeout(() => URL.revokeObjectURL(address), KEEP_ADDRESS);
    } catch (openError) {
      tab?.close();
      setError(getApiErrorMessage(openError));
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={isLoading}
        onClick={handleOpen}
        className="break-all text-left text-xs font-semibold text-[#1E5A3B] hover:underline disabled:opacity-50"
      >
        {label}
      </button>
      {error && <span role="alert" className="block text-xs text-red-600">{error}</span>}
    </>
  );
}