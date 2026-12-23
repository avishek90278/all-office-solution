"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download } from "lucide-react";
import ToolShell from "@/components/ToolShell";
import { getToolById } from "@/lib/tools";
import { safeFileName, triggerBlobDownload } from "@/lib/format";

type QrMode = "url" | "wifi" | "vcard" | "text";

export default function QrPage() {
  const tool = getToolById("qr")!;
  const [mode, setMode] = useState<QrMode>("url");
  const [url, setUrl] = useState("https://all-office-solution.vercel.app");
  const [text, setText] = useState("");
  const [wifiSsid, setWifiSsid] = useState("");
  const [wifiPass, setWifiPass] = useState("");
  const [wifiEnc, setWifiEnc] = useState<"WPA" | "WEP" | "nopass">("WPA");
  const [vcardName, setVcardName] = useState("");
  const [vcardPhone, setVcardPhone] = useState("");
  const [vcardEmail, setVcardEmail] = useState("");
  const [fgColor, setFgColor] = useState("#0f172a");
  const [bgColor, setBgColor] = useState("#ffffff");
  const [pngUrl, setPngUrl] = useState("");
  const [svgStr, setSvgStr] = useState("");

  const payload = (() => {
    if (mode === "url") return url.trim() || "https://example.com";
    if (mode === "wifi") return `WIFI:T:${wifiEnc};S:${wifiSsid};P:${wifiPass};;`;
    if (mode === "vcard") {
      return `BEGIN:VCARD\nVERSION:3.0\nFN:${vcardName}\nTEL:${vcardPhone}\nEMAIL:${vcardEmail}\nEND:VCARD`;
    }
    return text.trim() || "AllOffice Studio";
  })();

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(payload, {
      width: 640,
      margin: 2,
      color: { dark: fgColor, light: bgColor },
    })
      .then((res) => active && setPngUrl(res))
      .catch(() => {});

    QRCode.toString(payload, {
      type: "svg",
      margin: 2,
      color: { dark: fgColor, light: bgColor },
    })
      .then((res) => active && setSvgStr(res))
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [payload, fgColor, bgColor]);

  const downloadPng = async () => {
    const res = await fetch(pngUrl);
    triggerBlobDownload(await res.blob(), `${safeFileName(mode, "qr")}-code.png`);
  };

  const downloadSvg = () => {
    const blob = new Blob([svgStr], { type: "image/svg+xml" });
    triggerBlobDownload(blob, `${safeFileName(mode, "qr")}-code.svg`);
  };

  return (
    <ToolShell tool={tool}>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        <div className="md:col-span-7 surface-card p-6 space-y-5">
          <div className="flex flex-wrap gap-2">
            {([
              { id: "url" as const, label: "URL" },
              { id: "wifi" as const, label: "Wi-Fi" },
              { id: "vcard" as const, label: "Contact Card" },
              { id: "text" as const, label: "Text" },
            ]).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border tracking-wide ${
                  mode === m.id ? "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent" : "border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {mode === "url" && (
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
              Website URL
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                className="mt-1.5 w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </label>
          )}

          {mode === "wifi" && (
            <div className="space-y-3">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Network Name (SSID)
                <input
                  type="text"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Password
                  <input
                    type="text"
                    value={wifiPass}
                    onChange={(e) => setWifiPass(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Security
                  <select
                    value={wifiEnc}
                    onChange={(e) => setWifiEnc(e.target.value as "WPA" | "WEP" | "nopass")}
                    className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="WPA">WPA / WPA2</option>
                    <option value="WEP">WEP</option>
                    <option value="nopass">None (Open)</option>
                  </select>
                </label>
              </div>
            </div>
          )}

          {mode === "vcard" && (
            <div className="space-y-3">
              <input
                type="text"
                value={vcardName}
                onChange={(e) => setVcardName(e.target.value)}
                placeholder="Full Name"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="tel"
                value={vcardPhone}
                onChange={(e) => setVcardPhone(e.target.value)}
                placeholder="Phone Number"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                type="email"
                value={vcardEmail}
                onChange={(e) => setVcardEmail(e.target.value)}
                placeholder="Email Address"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          )}

          {mode === "text" && (
            <textarea
              rows={4}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Enter any note, code, or message..."
              className="w-full p-3 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          )}

          <div className="grid grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Foreground Color
              <input
                type="color"
                value={fgColor}
                onChange={(e) => setFgColor(e.target.value)}
                className="mt-1 w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
              />
            </label>
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              Background Color
              <input
                type="color"
                value={bgColor}
                onChange={(e) => setBgColor(e.target.value)}
                className="mt-1 w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
              />
            </label>
          </div>
        </div>

        <div className="md:col-span-5 surface-card p-6 flex flex-col items-center justify-center gap-4">
          {pngUrl && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={pngUrl}
              alt="Generated QR Code"
              className="w-56 h-56 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm"
            />
          )}
          <div className="flex gap-2 w-full">
            <button type="button" onClick={downloadPng} disabled={!pngUrl} className="btn-primary flex-1 text-sm py-2.5">
              <Download size={15} /> PNG
            </button>
            <button type="button" onClick={downloadSvg} disabled={!svgStr} className="btn-secondary flex-1 text-sm py-2.5">
              <Download size={15} /> SVG
            </button>
          </div>
        </div>
      </div>
    </ToolShell>
  );
}
