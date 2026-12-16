const {
  getPostUrl,
  escapeHtml,
  resolveAsset,
  getPostCategorySlug,
  getPostCategorySlugs,
  getPostTagColor,
  getPostSearchText
} = require("./utils");
const { reportAccessAttrs } = require("./report-access");

function renderStoryCarousel({
  depth,
  posts,
  carouselId,
  sectionClass = "",
  sectionStyle = ""
}) {
  if (!posts || posts.length === 0) return "";

  const cards = posts
    .map((post) => {
      const categorySlug = getPostCategorySlug(post);
      const tagColor = getPostTagColor(post);
      const searchText = getPostSearchText(post);
      const postUrl = getPostUrl(depth, post);
      return `
            <article class="mm-card stories-item" data-category="${escapeHtml(categorySlug)}" data-categories="${escapeHtml(getPostCategorySlugs(post).join(" "))}" data-slug="${escapeHtml(post.slug)}" data-search="${escapeHtml(searchText)}">
              <img src="${resolveAsset(depth, post.coverImage, { cloudinaryWidth: 800 })}" alt="${escapeHtml(post.coverImageAlt || post.title)}" class="mm-img" loading="lazy" decoding="async">
              <span class="mm-tag mm-tag--${escapeHtml(categorySlug)}" style="background:${tagColor};"></span>
              <div class="mm-box">
                <p class="mm-head">${escapeHtml(post.excerpt || post.title)}</p>
                <a href="${postUrl}" class="mm-cta"${reportAccessAttrs(depth, post)}>Read more<span class="visually-hidden">: ${escapeHtml(post.readMoreTitle || post.title)}</span> <span aria-hidden="true"><img src="${resolveAsset(depth, "pixelated-arrow.svg")}" alt="" style="width: 18px; padding-top: 7px;"/></span></a>
              </div>
            </article>`;
    })
    .join("\n");

  return `
<section class="mm-section mm-touch-carousel ${sectionClass}" data-carousel-id="${carouselId}"${sectionStyle ? ` style="${sectionStyle}"` : ""}>
    <div class="mm-container">
      <div class="mm-carousel-area">
        <div class="mm-nav">
          <button class="mm-nav-btn mm-prev-btn" data-carousel="${carouselId}" aria-label="Previous stories">
            <img src="${resolveAsset(depth, "pixelated-arrow-2.svg")}" alt="" style="width: 20px;"/>
          </button>
          <button class="mm-nav-btn mm-next-btn" data-carousel="${carouselId}" aria-label="Next stories">
            <img src="${resolveAsset(depth, "pixelated-arrow.svg")}" alt="" style="width: 20px;"/>
          </button>
        </div>

        <div class="mm-carousel-viewport">
          <div class="mm-carousel-track" data-carousel-track="${carouselId}">
            ${cards}
          </div>
        </div>
      </div>
    </div>
  </section>`;
}

module.exports = { renderStoryCarousel };
