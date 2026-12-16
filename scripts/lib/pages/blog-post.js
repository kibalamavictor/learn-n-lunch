const { escapeHtml, resolveAsset, formatPublishDate, markdownToHtml, resolveMarkdownPaths, isReportPost, defaultFooterCta } = require("../utils");
const { renderPage } = require("../partials");
const { renderDownloadModal } = require("../report-access");
const { renderStoryCarousel } = require("../carousel");
const {
  resolveBlogPostSeo,
  buildCanonicalUrl,
  toAbsoluteAssetUrl,
  buildOrganizationJsonLd,
  buildBlogPostingJsonLd,
  buildBreadcrumbJsonLd
} = require("../seo");

function renderPdfReportSection({ post, depth, gated }) {
  const pdfUrl = resolveAsset(depth, post.reportPdf);
  const downloadLabel = post.reportPdfLabel || `${post.title} (PDF)`;
  const introHtml = post.body
    ? resolveMarkdownPaths(markdownToHtml(post.body), depth)
    : post.excerpt
      ? `<p class="pdf-report-intro">${escapeHtml(post.excerpt)}</p>`
      : "";

  const viewer = `
      <div class="pdf-report-actions">
        <a href="${pdfUrl}" class="pdf-report-btn" download>
          Download PDF
        </a>
        <a href="${pdfUrl}" class="pdf-report-btn" target="_blank" rel="noopener noreferrer">
          Open in new tab
        </a>
      </div>
      <div class="pdf-report-viewer">
        <iframe
          src="${pdfUrl}"
          title="${escapeHtml(downloadLabel)}"
          class="pdf-report-frame"
        ></iframe>
      </div>`;
  if (gated) return `<div class="pdf-report-section">
      <img src="${escapeHtml(resolveAsset(depth, post.coverImage))}" alt="${escapeHtml(post.coverImageAlt || post.title)}" style="width:100%;height:auto;display:block;margin-bottom:24px">
      <button type="button" class="pdf-report-btn" data-report-download data-report-open data-report-inline data-report-pdf="${escapeHtml(pdfUrl)}" data-report-title="${escapeHtml(post.title)}">Read the full report</button>
      <noscript><p>Enable JavaScript to register for the report or contact info@learnandlunch.org.</p></noscript>
    </div>`;
  return `<div class="pdf-report-section">${introHtml}${viewer}</div>`;
}

function renderBlogPost({ site, post, relatedPosts, reportAccessForm }) {
  const depth = 2;
  const category = (post.tags && post.tags[0]) || "Story";
  const seo = resolveBlogPostSeo({ site, post });
  const isPdfReport = Boolean(post.reportPdf);
  const gated = isPdfReport && Boolean(reportAccessForm);
  const relatedTitle = isReportPost(post)
    ? "MORE REPORTS<br> &amp; DOCUMENTS"
    : 'PEOPLE<br><span class="related-title-highlight">ALSO READ</span>';

  const relatedSectionHtml =
    relatedPosts.length > 0
      ? `
<div class="donor-highlight-container stories-article" data-category="all" style="max-width: 1140px; margin: 0 auto; padding: 1.5rem 0 0;">
  <p class="stories-recents-title">${relatedTitle}</p>
</div>

${renderStoryCarousel({
  depth,
  posts: relatedPosts,
  carouselId: "blog-related",
  sectionClass: "stories-article",
  sectionStyle: "background: white; padding: 56px 20px 20px; max-width: 1140px; margin: 0 auto;"
})}`
      : "";

  const coverCredit = String(post.coverImageCredit || "").trim();
  const heroImageHtml = isPdfReport
    ? ""
    : `
    <figure class="exam-story-image-wrapper">
      <img
        src="${resolveAsset(depth, post.coverImage)}"
        alt="${escapeHtml(post.coverImageAlt || post.title)}"
        class="exam-story-hero-image"
      />
      ${
        coverCredit
          ? `<figcaption class="story-photo-credit">${escapeHtml(coverCredit)}</figcaption>`
          : ""
      }
    </figure>`;

  const mainContentHtml = isPdfReport
    ? renderPdfReportSection({ post, depth, gated })
    : `
    <div class="blog-content">
        ${resolveMarkdownPaths(markdownToHtml(post.body), depth)}
    </div>`;

  const body = `
<div class="exam-story-container${isPdfReport ? " exam-story-container--pdf-report" : ""}">
  <div class="exam-story-header">
   <a href="${resolveAsset(depth, "stories/")}">  <button class="back-button" aria-label="Back to stories">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M19 12H5M12 19l-7-7 7-7"/>
            </svg>
        </button>
    </a>
    <div class="category-badge">${escapeHtml(category)}</div>
    <button class="share-button" type="button">
      Share
      <img src="${resolveAsset(depth, "students/students/share-icon.svg")}" alt="" />
    </button>
  </div>

  <div class="exam-story-content">
    <div class="exam-story-meta">
      <span class="publish-date">${formatPublishDate(post.publishedAt)}</span>
      ${
        post.author
          ? `<span class="exam-story-meta-sep" aria-hidden="true">·</span>
      <span class="story-author">By ${escapeHtml(post.author)}</span>`
          : ""
      }
    </div>

    <h1 class="exam-story-title">${escapeHtml(post.title).toUpperCase().replace(" MY", "<br> MY")}</h1>

    ${heroImageHtml}

    ${mainContentHtml}
  </div>
</div>

${relatedSectionHtml}
${gated ? renderDownloadModal(site, reportAccessForm) : ""}`;

  const imageUrl = seo.ogImage ? toAbsoluteAssetUrl(site, seo.ogImage) : "";
  const canonicalUrl = buildCanonicalUrl(site, seo.canonicalPath);

  return renderPage({
    site,
    depth,
    title: seo.title,
    description: seo.description,
    canonicalPath: seo.canonicalPath,
    ogImage: seo.ogImage,
    ogImageAlt: seo.ogImageAlt,
    keywords: seo.keywords,
    ogType: seo.ogType,
    articleMeta: seo.articleMeta,
    structuredData: [
      buildOrganizationJsonLd(site),
      buildBlogPostingJsonLd({
        site,
        post,
        canonicalUrl,
        imageUrl
      }),
      buildBreadcrumbJsonLd(site, [
        { name: "Home", path: "/" },
        { name: "Stories", path: "/stories/" },
        { name: post.title, path: seo.canonicalPath }
      ])
    ],
    activePath: "/stories",
    ...(gated ? { scripts: ["js/app.js", "js/report-download.js"] } : {}),
    footerCta: defaultFooterCta(depth),
    body
  });
}

module.exports = { renderBlogPost };
