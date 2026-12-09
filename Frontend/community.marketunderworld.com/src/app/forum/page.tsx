import Image from "next/image";
import Link from "next/link";
import { getCommunities } from "@/lib/api/community";
import { XenCategoryTable } from "@/components/forums/xen-category-table";
import { groupBoards } from "@/lib/forum-groups";

// The hub is the same for every visitor (per-user bits like the menu render in the browser) and its
// data is already memoized for 30-60s, so serve a cached render and rebuild it at most every 30s
// instead of re-rendering on each request. force-static is needed because the shared CMS/community
// fetch helpers use cache: "no-store", which would otherwise make the route dynamic. Load test on
// the Hostinger box: ~120 req/s rendering per request.
export const dynamic = "force-static";
export const revalidate = 30;

export default async function ForumHubPage() {
  const allCommunities = await getCommunities();
  const groups = groupBoards(allCommunities);
  const recent = allCommunities
    .filter((c) => c.isForum && c.latest)
    .sort((x, y) => (y.latest!.at - x.latest!.at))
    .slice(0, 8);

  return (
    <div className="baal-page">

      {/* ── EPIC HERO ── */}
      <section className="baal-hero">
        <div className="baal-hero-bg">
          <Image
            src="/baal_hero_bg.jpg"
            alt="Baal — god of storms"
            fill
            priority
            style={{ objectFit: "cover", objectPosition: "center 20%" }}
          />
        </div>

        {/* Animated lightning vignette overlay */}
        <div className="baal-hero-vignette" />
        <div className="baal-hero-scanlines" />

        {/* Particle sparks */}
        <div className="baal-sparks" aria-hidden="true">
          {Array.from({ length: 20 }).map((_, i) => (
            <span key={i} className="baal-spark" style={{ "--i": i } as React.CSSProperties} />
          ))}
        </div>

        <div className="baal-hero-content">
          <div className="baal-eyebrow">
            <span className="baal-eyebrow-icon">⚡</span>
            Hell Road Communities
          </div>
          <h1 className="baal-title">
            <span className="baal-title-glow">BAAL</span>
            <span className="baal-title-sub">בַּעַל</span>
          </h1>
          <p className="baal-subtitle">
            Lord &bull; Master &bull; Storm-bringer
          </p>
          <div className="baal-hero-divider">
            <span />
            <span className="baal-divider-rune">𓂀</span>
            <span />
          </div>
          <p className="baal-hero-desc">
            Canaanite god of fertility, storms, lightning, thunder, and rain.
            Worshiped across ancient Canaan — his name means <em>"lord"</em> or <em>"master."</em>
          </p>
          <a href="#communities" className="baal-cta">
            Enter the Communities
            <span className="baal-cta-arrow">↓</span>
          </a>
        </div>

        {/* Scroll indicator */}
        <div className="baal-scroll-hint" aria-hidden="true">
          <div className="baal-scroll-line" />
        </div>
      </section>

      {/* ── ATTRIBUTES STRIP ── */}
      <section className="baal-attrs">
        {[
          { icon: "⚡", label: "Lightning", sub: "Storm-wielder" },
          { icon: "🌩️", label: "Thunder",   sub: "Sky sovereign" },
          { icon: "🌧️", label: "Rain",       sub: "Fertility god" },
          { icon: "👑", label: "Lord",       sub: "Master & King" },
          { icon: "🔥", label: "Sacrifice",  sub: "Worshiped in fire" },
        ].map((a) => (
          <div key={a.label} className="baal-attr-item">
            <div className="baal-attr-icon">{a.icon}</div>
            <div className="baal-attr-label">{a.label}</div>
            <div className="baal-attr-sub">{a.sub}</div>
          </div>
        ))}
      </section>

      {/* ── LORE + IDOL SECTION ── */}
      <section className="baal-lore">
        <div className="baal-lore-inner">
          <div className="baal-lore-text">
            <div className="baal-section-eyebrow">Ancient Lore</div>
            <h2 className="baal-section-title">The Definition of Baal</h2>
            <div className="baal-lore-body">
              <p>
                <span className="baal-dropcap">B</span>aal was the supreme deity in the Canaanite pantheon —
                the rider of clouds, hurler of lightning, master of storms. His name, meaning{" "}
                <strong>"lord"</strong> or <strong>"master,"</strong> was not merely a title but a proclamation
                of absolute dominion over sky, earth, and sea.
              </p>
              <p>
                As god of fertility, storms, lightning, thunder, and rain, Baal was seen as the force
                that brought life-giving rains to parched fields — and the terrifying power that could
                destroy with a single bolt from the heavens. He was worshiped across ancient Canaan in ways
                described as <em>horrible</em> by biblical accounts.
              </p>
              <p>
                Israel itself was seduced into his worship — the tension between the monotheistic covenant
                and the allure of Baal's storms forms one of the Bible's defining conflicts.
              </p>
            </div>
            <div className="baal-tags">
              {["Canaanite", "Storm God", "Fertility", "Ancient Near East", "Hebrew Mind", "Biblical History"].map(tag => (
                <span key={tag} className="baal-tag">#{tag}</span>
              ))}
            </div>
          </div>

          <div className="baal-idol-wrap">
            <div className="baal-idol-glow" />
            <Image
              src="/baal_stone_idol.jpg"
              alt="Ancient Baal stone idol"
              width={380}
              height={507}
              className="baal-idol-img"
            />
            <div className="baal-idol-caption">
              <span>Baal • c. 1400–1200 BCE</span>
              <span>Storm & Fertility Deity · Canaan</span>
            </div>
          </div>
        </div>
      </section>

      {/* ── COMMUNITIES ── */}
      <section className="baal-communities" id="communities">
        <div className="baal-communities-inner">
          <div className="baal-section-eyebrow">Explore</div>
          <h2 className="baal-section-title">Join a Community</h2>
          <p className="baal-communities-lead">
            Real, moderated spaces for those who think differently — security researchers, educators,
            investors, traders, and builders.
          </p>

          <div className="grid grid-cols-1 lg:grid-cols-4 gap-8 mt-8">
            <div className="lg:col-span-3">
              {groups.map((g) => <XenCategoryTable key={g.slug} category={g} />)}
            </div>
            <aside className="lg:col-span-1">
              <div className="rounded-lg border border-[#2b2b36] bg-[#121217] overflow-hidden sticky top-36">
                <div className="px-4 py-3 bg-[#1c1824] border-b border-[#2e293a] text-sm font-bold text-[#e6d8c8]">Latest discussions</div>
                {recent.length === 0 ? (
                  <p className="p-4 text-xs text-gray-400">Nothing posted yet. Pick a board and start the first thread.</p>
                ) : (
                  <ul className="divide-y divide-[#202029]">
                    {recent.map((c) => (
                      <li key={c.slug} className="p-3">
                        <Link href={`/forum/thread/${c.latest!.tid}?c=${c.slug}`} className="block text-xs font-semibold text-[#cfcfdc] hover:text-red-400 truncate" title={c.latest!.title}>{c.latest!.title}</Link>
                        <p className="text-[11px] text-gray-400 mt-0.5 truncate">{c.name} · {c.latest!.by}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </aside>
          </div>

          <p className="mt-8 text-sm text-gray-400">New here? <Link href="/forum/join" className="underline text-red-300">Start with the guide</Link>: what you want to learn, the rules, and how access and payment work.</p>

          {/* Access tiers notice */}
          <Link href="/access" className="baal-access-notice">
            <div className="baal-access-notice-icon">🔑</div>
            <div className="baal-access-notice-text">
              <strong>Looking for Marketplace, Global Elite, or VIP access?</strong>
              <p>Those are platform-wide tiers — unlock them on the Access page.</p>
            </div>
            <div className="baal-access-arrow">→</div>
          </Link>
        </div>
      </section>

      {/* ── CINEMATIC DIVIDER ── */}
      <div className="baal-cinematic-divider">
        <div className="baal-cinematic-line" />
        <span className="baal-cinematic-glyph">⚡ HELL ROAD ⚡</span>
        <div className="baal-cinematic-line" />
      </div>

    </div>
  );
}
