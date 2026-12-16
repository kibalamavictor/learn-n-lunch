const {
  getPostUrl,
  getPostTagColor,
  escapeHtml,
  resolveAsset,
  getPostCategorySlug,
  getPostCategorySlugs,
  getPostSearchText
} = require("../utils");
const { renderPage } = require("../partials");
const { renderDownloadModal, reportAccessAttrs } = require("../report-access");
const { renderStoryCarousel } = require("../carousel");
const {
  resolvePageSeo,
  buildCanonicalUrl,
  buildOrganizationJsonLd,
  buildBreadcrumbJsonLd,
  buildCollectionPageJsonLd,
  buildItemListJsonLd
} = require("../seo");

function renderFeaturedHero(depth, post) {
  if (!post) return "";
  const categorySlug = getPostCategorySlug(post);
  const searchText = getPostSearchText(post);

  return `
    <div class="st-hero-container stories-item" data-category="${escapeHtml(categorySlug)}" data-categories="${escapeHtml(getPostCategorySlugs(post).join(" "))}" data-slug="${escapeHtml(post.slug)}" data-search="${escapeHtml(searchText)}">
        <div class="makerere-lunch-section">
            <div class="makerere-lunch-image-wrapper">
                <img src="${resolveAsset(depth, post.coverImage)}" alt="${escapeHtml(post.coverImageAlt || post.title)}">
            </div>
            
            <div class="makerere-lunch-content">
                <h2 class="makerere-lunch-title">${escapeHtml(post.title)}</h2>
                <p class="makerere-lunch-description">${escapeHtml(post.excerpt)}</p>
                <a href="${getPostUrl(depth, post)}" class="makerere-lunch-cta-btn"${reportAccessAttrs(depth, post)}>
                Read more
                <span class="makerere-lunch-arrow"><img src="${resolveAsset(depth, "pixelated-arrow.svg")}" class="arrow-move" alt="" style="width: 18px; padding-top: 7px;"/></span>
                </a>
            </div>
        </div>
    </div>`;
}

function getPostsForCategory(posts, categorySlug) {
  return posts.filter((post) => getPostCategorySlugs(post).includes(categorySlug));
}

function formatSectionTitle(title) {
  const parts = title.split(" & ");
  let firstLine;
  let lastLine;
  if (parts.length > 1) {
    firstLine = `${escapeHtml(parts[0])} &amp;`;
    lastLine = escapeHtml(parts.slice(1).join(" & "));
  } else {
    const words = title.trim().split(/\s+/);
    if (words.length === 1) return `<span class="stories-title-last-line">${escapeHtml(title)}</span>`;
    lastLine = escapeHtml(words.pop());
    firstLine = escapeHtml(words.join(" "));
  }
  return `<span class="stories-title-first-line">${firstLine}</span><br><span class="stories-title-last-line">${lastLine}</span>`;
}

function renderCategoryFeatures(depth, posts) {
  return `<div class="stories-feature-grid">${posts.slice(0, 3).map((post, index) => `
    <article class="stories-feature-card stories-item${index === 0 ? ' stories-feature-lead' : ''}" data-slug="${escapeHtml(post.slug)}" data-categories="${escapeHtml(getPostCategorySlugs(post).join(' '))}" data-search="${escapeHtml(getPostSearchText(post))}">
      <img class="stories-feature-image" src="${resolveAsset(depth, post.coverImage)}" alt="${escapeHtml(post.coverImageAlt || post.title)}" loading="lazy">
      <span class="stories-feature-tag" style="background:${getPostTagColor(post)}" aria-hidden="true"></span>
      <div class="stories-feature-copy">
        <h2>${escapeHtml(post.title)}</h2>
        ${index === 0 && post.excerpt && post.excerpt !== post.title ? `<p>${escapeHtml(post.excerpt)}</p>` : ''}
        <a class="makerere-lunch-cta-btn" href="${getPostUrl(depth, post)}"${reportAccessAttrs(depth, post)}>Read more<span class="visually-hidden">: ${escapeHtml(post.readMoreTitle || post.title)}</span> <span class="makerere-lunch-arrow" aria-hidden="true"><img src="${resolveAsset(depth, "pixelated-arrow.svg")}" class="arrow-move" alt="" style="width: 18px; padding-top: 7px;"/></span></a>
      </div>
    </article>`).join('')}</div>`;
}

function renderCategorySection(depth, { categorySlug, title, posts, carouselId }) {
  if (!posts.length) return "";

  return `
  <div class="stories-category-section" data-category="${escapeHtml(categorySlug)}">
    <div class="donor-highlight-container stories-section-heading">
      <h2 class="stories-recents-title"><span class="stories-section-title-text">${formatSectionTitle(title)}</span></h2>
    </div>

    ${renderCategoryFeatures(depth, posts)}
    ${renderStoryCarousel({
      depth,
      posts,
      carouselId,
      sectionClass: "stories-results-carousel",
      sectionStyle: "background: white; padding: 20px 20px 20px; max-width: 1140px; margin: 0 auto;"
    })}
  </div>`;
}

function renderStories({ site, page, publishedPosts, reportAccessForm, reportAccessFile }) {
  const depth = 1;
  const listingPosts = publishedPosts.map(post => ({
    reportAccess: Boolean(reportAccessForm && post.reportPdf === reportAccessFile),
    ...post,
    excerpt: page.storyExcerpts?.[post.slug] || post.excerpt,
    readMoreTitle: page.storyReadMoreTitles?.[post.slug]
  }));
  const sortedPosts = listingPosts.sort((a, b) => {
    const da = new Date(a.publishedAt || 0).getTime();
    const db = new Date(b.publishedAt || 0).getTime();
    return db - da;
  });

  const allFilters = Array.isArray(page.filters) ? page.filters : [{ label: "All", slug: "all" }];
  const filters = allFilters.filter(
    (filter) => filter.slug === "all" || filter.slug === "news" || getPostsForCategory(sortedPosts, filter.slug).length > 0
  );
  const categoryFilters = filters.filter((filter) => filter.slug !== "all");

  const filterButtons = filters
    .map((filter, index) => {
      const classMap = {
        all: "white",
        students: "blue",
        events: "yellow",
        reports: "mint",
        donors: "dark",
        news: "lavender"
      };
      const className = classMap[filter.slug] || "white";
      return `<button class="stories-filter-btn ${className}${index === 0 ? " active" : ""}" data-category="${escapeHtml(filter.slug)}">${escapeHtml(filter.label)}</button>`;
    })
    .join("\n      ");

  const lead = sortedPosts[0];
  const recentsSection = `
  <div class="stories-category-section" data-category="all">
    <div class="donor-highlight-container stories-section-heading">
      <h2 class="stories-recents-title"><span class="stories-section-title-text"><span class="stories-title-last-line">${escapeHtml(page.sectionHeadings?.all || "RECENTS")}</span></span></h2>
    </div>

    ${renderFeaturedHero(depth, lead)}

    ${renderStoryCarousel({
      depth,
      posts: sortedPosts,
      carouselId: "stories-recents",
      sectionClass: "stories-results-carousel",
      sectionStyle: "background: white; padding: 20px 20px 56px; max-width: 1140px; margin: 0 auto;"
    })}
  </div>`;

  const categorySections = categoryFilters
    .map((filter) =>
      renderCategorySection(depth, {
        categorySlug: filter.slug,
        title: page.sectionHeadings?.[filter.slug] || filter.label,
        posts: getPostsForCategory(sortedPosts, filter.slug),
        carouselId: `stories-${filter.slug}`
      })
    )
    .join("\n");

  const body = `
<section class="stories-section">
  <div class="stories-container">
    <div class="stories-text-area">
      <h1 class="stories-hero-heading">${escapeHtml(page.hero.heading).replace(" &amp; ", "<br>&amp; ")}</h1>
      <div class="stories-hero-desc">
        <p>${escapeHtml(page.hero.description)}</p>
      </div>
    </div>

    <div class="stories-search-bar">
      <div class="stories-search-input">
        <svg class="stories-search-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true" focusable="false"><circle cx="10" cy="10" r="7.5"/><path d="m15.5 15.5 6 6"/></svg>
        <input type="text" id="storiesSearchInput" placeholder="${escapeHtml(page.search?.placeholder || "Search stories...")}" aria-label="${escapeHtml(page.search?.label || "Search stories")}">
      </div>
      <button class="stories-search-btn" id="storiesSearchBtn" type="button">Search</button>
    </div>

    <div class="stories-filter-buttons">
      ${filterButtons}
    </div>
  </div>
</section>

<section class="stories-results" id="storiesResults">
  <p id="storiesEmptyState" class="stories-empty-state" hidden
    data-empty-category-search="${escapeHtml(page.search?.emptyCategorySearch || "")}"
    data-empty-search="${escapeHtml(page.search?.emptySearch || "")}"
    data-empty-category="${escapeHtml(page.search?.emptyCategory || "")}">${escapeHtml(page.search?.empty || "No stories match your search. Try another keyword or filter.")}</p>

  ${recentsSection}

  ${categorySections}
</section>
${reportAccessForm ? renderDownloadModal(site, reportAccessForm) : ""}`;

  const seo = resolvePageSeo({
    site,
    page,
    canonicalPath: "/stories/",
    defaults: {
      title: `Campus Stories & Updates | ${site.siteName}`,
      description: page.hero?.description,
      ogImage: publishedPosts[0]?.coverImage || site.defaultOgImage,
      keywords: "campus hunger stories, student welfare Uganda, Learn And Lunch updates"
    }
  });
  const canonicalUrl = buildCanonicalUrl(site, seo.canonicalPath);

  return renderPage({
    site,
    depth,
    title: seo.title,
    description: seo.description,
    social: seo.social,
    canonicalPath: seo.canonicalPath,
    ogImage: seo.ogImage,
    ogImageAlt: seo.ogImageAlt,
    keywords: seo.keywords,
    ogType: seo.ogType,
    structuredData: [
      buildOrganizationJsonLd(site),
      buildCollectionPageJsonLd({
        site,
        canonicalUrl,
        name: seo.title,
        description: seo.description,
        items: sortedPosts
      }),
      buildItemListJsonLd(site, sortedPosts),
      buildBreadcrumbJsonLd(site, [
        { name: "Home", path: "/" },
        { name: "Stories", path: "/stories/" }
      ])
    ].filter(Boolean),
    activePath: "/stories",
    ...(reportAccessForm ? { scripts: ["js/app.js", "js/report-download.js"] } : {}),
    footerCta: {
      title: "BE PART OF THE MOVEMENT.",
      buttonLabel: "Donate Now",
      buttonUrl: resolveAsset(depth, "donate/"),
      backgroundImage: "/stories/stories/stories-footer.png",
      backgroundImageAlt: "Volunteers packing food",
      qrImage: "/qr-code.png",
      qrImageAlt: "Scan to email info@learnandlunch.org"
    },
    body
  });
}

module.exports = { renderStories };
