import React, { Suspense, lazy } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { SeoHead } from '../components/SeoHead';
import { ToolWorkspaceLayout } from '../components/ToolWorkspaceLayout';
import { useApp } from '../context/AppContext';
import { useSmartBack } from '../hooks/useSmartBack';
import { SEO_BRAND, buildToolStructuredData } from '../lib/seo';

const ImageToolsWorkspace = lazy(() =>
  import('../tools/ImageToolsWorkspace').then((m) => ({ default: m.ImageToolsWorkspace })),
);
const PdfToolsWorkspace = lazy(() =>
  import('../tools/PdfToolsWorkspace').then((m) => ({ default: m.PdfToolsWorkspace })),
);
const DocumentStudioWorkspace = lazy(() =>
  import('../tools/DocumentStudioWorkspace').then((m) => ({ default: m.DocumentStudioWorkspace })),
);
const QrBarcodeWorkspace = lazy(() =>
  import('../tools/QrBarcodeWorkspace').then((m) => ({ default: m.QrBarcodeWorkspace })),
);
const TextToolsWorkspace = lazy(() =>
  import('../tools/TextToolsWorkspace').then((m) => ({ default: m.TextToolsWorkspace })),
);
const CalculatorHubWorkspace = lazy(() =>
  import('../tools/CalculatorHubWorkspace').then((m) => ({ default: m.CalculatorHubWorkspace })),
);
const FileConverterWorkspace = lazy(() =>
  import('../tools/FileConverterWorkspace').then((m) => ({ default: m.FileConverterWorkspace })),
);

export const ToolPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { tools, categories, t } = useApp();
  const handleBack = useSmartBack('/');
  const tool = tools.find((item) => item.slug === slug);
  const primaryCategory = tool ? categories.find((c) => c.slug === tool.category) : undefined;

  if (!tool) {
    return (
      <div className="mx-auto max-w-4xl px-4 sm:px-6 py-8 space-y-8">
        <SeoHead
          title={`Tool Not Found — ${SEO_BRAND}`}
          description={`The requested tool could not be found on ${SEO_BRAND}.`}
          canonicalPath={null}
          robots="noindex, nofollow"
          structuredData={null}
        />
        <div>
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200/90 dark:border-white/[0.1] bg-white dark:bg-[#131221]/90 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#19182D] hover:border-violet-400/50 transition-colors min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{t('backLabel')}</span>
          </button>
        </div>
        <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/95 dark:bg-[#131221]/90 p-10 text-center space-y-4">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {t('toolNotFound')}
          </h1>
          <Link
            to="/tools"
            className="inline-block rounded-xl bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-500 transition-colors"
          >
            {t('backToTools')}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <ToolWorkspaceLayout tool={tool}>
      <SeoHead
        title={`${tool.name} — Free Online Tool | ${SEO_BRAND}`}
        description={`${tool.description} Free online utility by ${SEO_BRAND}.`}
        canonicalPath={`/tool/${tool.slug}`}
        robots="index, follow"
        structuredData={buildToolStructuredData(tool, primaryCategory)}
      />
      <ErrorBoundary>
        <Suspense
          fallback={
            <div className="flex items-center justify-center py-16 text-sm text-slate-500 gap-2">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Loading tool engine...</span>
            </div>
          }
        >
          {tool.engine === 'image' && <ImageToolsWorkspace slug={tool.slug} />}
          {tool.engine === 'pdf' && <PdfToolsWorkspace slug={tool.slug} />}
          {tool.engine === 'document' && <DocumentStudioWorkspace slug={tool.slug} />}
          {tool.engine === 'qr' && <QrBarcodeWorkspace slug={tool.slug} />}
          {tool.engine === 'text' && <TextToolsWorkspace slug={tool.slug} />}
          {tool.engine === 'calculator' && <CalculatorHubWorkspace slug={tool.slug} />}
          {tool.engine === 'file' && <FileConverterWorkspace slug={tool.slug} />}
        </Suspense>
      </ErrorBoundary>
    </ToolWorkspaceLayout>
  );
};
