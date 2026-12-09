"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, TriangleAlert } from "lucide-react";
import { WorkbenchPreviewPanel } from "@/components/preview/WorkbenchPreviewPanel";
import { MOCK_PREVIEW_FILES } from "@/lib/templates";

export default function SandboxPage() {
  const [files, setFiles] = useState(MOCK_PREVIEW_FILES);
  const [injectError, setInjectError] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const testPending = useRef(false);

  const previewFiles = useMemo(() => {
    if (!injectError) return files;
    return {
      ...files,
      "app.js": {
        ...files["app.js"],
        content: files["app.js"].content + `
;window.addEventListener("message", function injectTestError(event) {
  if (event.source !== window.parent || event.data?.type !== "ATOMS_TEST_ERROR") return;
  window.removeEventListener("message", injectTestError);
  throw new Error("M1 sandbox test error");
});
`,
      },
    };
  }, [files, injectError]);

  function handleBridge(event: MessageEvent) {
    if (testPending.current && event.data.type === "ATOMS_PREVIEW_READY") {
      testPending.current = false;
      iframeRef.current?.contentWindow?.postMessage({ type: "ATOMS_TEST_ERROR" }, "*");
    }
  }

  function changeFile(path: string, content: string) {
    setFiles((current) => ({ ...current, [path]: { ...current[path], content } }));
    testPending.current = false;
    setInjectError(false);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[1600px] flex-col gap-4 px-3 py-5 sm:px-8 sm:py-7">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/" aria-label="Back to Atoms Studio" className="rounded-lg border border-workbench-border p-2 bg-surface text-secondary hover:border-border-hover hover:bg-sand hover:text-ink">
            <ArrowLeft aria-hidden="true" className="size-4" />
          </Link>
          <h1 className="font-editorial text-3xl leading-none tracking-tight sm:text-4xl">Preview sandbox</h1>
        </div>
        <button
          type="button"
          lang="zh"
          aria-pressed={injectError}
          onClick={() => {
            testPending.current = !injectError;
            setInjectError(!injectError);
          }}
          className="inline-flex items-center gap-2 rounded-lg border border-workbench-border px-3 py-2 text-sm bg-surface text-ink hover:border-border-hover hover:bg-sand aria-pressed:border-danger-border aria-pressed:bg-danger-wash aria-pressed:text-danger"
        >
          <TriangleAlert aria-hidden="true" className="size-4" />
          {injectError ? "清除测试报错" : "注入测试报错"}
        </button>
      </header>
      <div className="h-[max(520px,calc(100dvh-112px))]">
        <WorkbenchPreviewPanel
          files={files}
          previewFiles={previewFiles}
          onChangeFile={changeFile}
          iframeRef={iframeRef}
          extraBridgeHandler={handleBridge}
        />
      </div>
    </main>
  );
}
