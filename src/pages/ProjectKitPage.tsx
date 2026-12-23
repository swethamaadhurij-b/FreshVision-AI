import JSZip from 'jszip';
import { useState } from 'react';
import { Check, Copy, Download, FileCode2, FolderDown } from 'lucide-react';
import { PYTHON_PROJECT_FILES } from '../data/pythonKit.ts';

export function ProjectKitPage() {
  const [activePath, setActivePath] = useState<string>(PYTHON_PROJECT_FILES[0].path);
  const [copied, setCopied] = useState(false);
  const [zipping, setZipping] = useState(false);

  const activeFile =
    PYTHON_PROJECT_FILES.find((f) => f.path === activePath) ?? PYTHON_PROJECT_FILES[0];

  async function handleCopy() {
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownloadSingle() {
    const blob = new Blob([activeFile.content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.path.split('/').pop() || 'file.txt';
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDownloadZip() {
    setZipping(true);
    try {
      const zip = new JSZip();
      const root = zip.folder('FreshVision-AI');
      if (!root) return;
      PYTHON_PROJECT_FILES.forEach((file) => {
        root.file(file.path, file.content);
      });
      // Create empty project directories expected by app.py & train_model.py
      root.folder('models');
      root.folder('dataset/train');
      root.folder('dataset/test');
      root.folder('static/uploads');
      root.folder('static/results');
      root.folder('static/css');
      root.folder('static/js');
      root.folder('templates');

      const blob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'FreshVision-AI-Python-Kit.zip';
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setZipping(false);
    }
  }

  return (
    <div className="space-y-6 panel-enter">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[#DDE4DE]">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#111A14]">
            Python Flask & EfficientNet-B0 Project Kit
          </h1>
          <p className="text-sm text-[#4D5E52] mt-1 max-w-2xl">
            Complete local source files for training your own TensorFlow/Keras EfficientNet-B0
            classifier, generating OpenCV Grad-CAM heatmaps, and running the Flask + SQLite web app
            in VS Code. No synthetic training metrics are fabricated.
          </p>
        </div>

        <button
          type="button"
          disabled={zipping}
          onClick={() => void handleDownloadZip()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#14532D] disabled:opacity-55 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderDown className="w-4 h-4" />
          {zipping ? 'Building ZIP...' : 'Download Full ZIP'}
        </button>
      </div>

      {/* Honest Model & Dataset Setup Note */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-[#DDE4DE] rounded-xl p-4 space-y-1.5">
          <p className="font-mono text-xs font-semibold text-[#15803D]">Step 1 · Dataset</p>
          <p className="text-sm font-semibold text-[#111A14]">Prepare labeled folders</p>
          <p className="text-xs text-[#4D5E52] leading-relaxed">
            Download a public dataset such as Kaggle&apos;s{' '}
            <em>Fruits fresh and rotten for classification</em> and place class folders under{' '}
            <code className="font-mono text-[11px] bg-[#EFF3EF] px-1 py-0.5 rounded">
              dataset/train/
            </code>{' '}
            and{' '}
            <code className="font-mono text-[11px] bg-[#EFF3EF] px-1 py-0.5 rounded">
              dataset/test/
            </code>
            .
          </p>
        </div>
        <div className="bg-white border border-[#DDE4DE] rounded-xl p-4 space-y-1.5">
          <p className="font-mono text-xs font-semibold text-[#15803D]">Step 2 · Train</p>
          <p className="text-sm font-semibold text-[#111A14]">Fine-tune EfficientNet-B0</p>
          <p className="text-xs text-[#4D5E52] leading-relaxed">
            Run{' '}
            <code className="font-mono text-[11px] bg-[#EFF3EF] px-1 py-0.5 rounded">
              python train_model.py
            </code>{' '}
            to train with augmentation, save the{' '}
            <code className="font-mono text-[11px] bg-[#EFF3EF] px-1 py-0.5 rounded">.keras</code>{' '}
            checkpoint, and export real Precision/Recall/F1 + confusion matrix files.
          </p>
        </div>
        <div className="bg-white border border-[#DDE4DE] rounded-xl p-4 space-y-1.5">
          <p className="font-mono text-xs font-semibold text-[#15803D]">Step 3 · Run</p>
          <p className="text-sm font-semibold text-[#111A14]">Launch Flask Server</p>
          <p className="text-xs text-[#4D5E52] leading-relaxed">
            Install{' '}
            <code className="font-mono text-[11px] bg-[#EFF3EF] px-1 py-0.5 rounded">
              requirements.txt
            </code>
            , then execute{' '}
            <code className="font-mono text-[11px] bg-[#EFF3EF] px-1 py-0.5 rounded">
              python app.py
            </code>{' '}
            to open the local Flask + SQLite + ReportLab application on port 5000.
          </p>
        </div>
      </div>

      {/* File Browser + Viewer */}
      <div className="bg-white border border-[#DDE4DE] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[520px]">
        <div className="lg:col-span-4 xl:col-span-3 border-b lg:border-b-0 lg:border-r border-[#DDE4DE] bg-[#F6F8F6] p-3 space-y-1">
          <p className="px-2.5 py-1.5 text-[11px] font-semibold text-[#6F8074]">
            FreshVision-AI/
          </p>
          {PYTHON_PROJECT_FILES.map((file) => {
            const active = file.path === activeFile.path;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setActivePath(file.path)}
                className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-xs font-mono transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0E3D22] text-white'
                    : 'text-[#4D5E52] hover:bg-white hover:text-[#111A14]'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{file.path}</span>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-8 xl:col-span-9 flex flex-col min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-[#DDE4DE]">
            <div className="min-w-0">
              <p className="font-mono text-xs font-semibold text-[#111A14] truncate">
                {activeFile.path}
              </p>
              <p className="text-[11px] text-[#6F8074] mt-0.5">{activeFile.description}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#DDE4DE] bg-white hover:bg-[#EFF3EF] text-xs font-medium text-[#111A14] cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={handleDownloadSingle}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-[#DDE4DE] bg-white hover:bg-[#EFF3EF] text-xs font-medium text-[#111A14] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            </div>
          </div>
          <pre className="flex-1 overflow-auto p-4 bg-[#111A14] text-[#E6EFE8] font-mono text-[12.5px] leading-relaxed">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </div>
  );
}
