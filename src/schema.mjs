/* ==========================================================================
   SYSUE OFFICE structured data
   SoftwareApplication, HowTo, FAQPage and BreadcrumbList per tool page;
   CollectionPage + BreadcrumbList per hub. Required by the CSO/GEO brief.
   ========================================================================== */

import { SITE, HUB_BY_ID, TOOLS, toolsForHub } from "./tools.mjs";
import { softwareSchema, howToSchema, faqSchema, breadcrumbSchema, localExecutionFacts } from "./layout.mjs";

export function toolSchemas(tool) {
  const hub = HUB_BY_ID[tool.hub];
  const canonical = SITE.origin + tool.path;

  return [
    softwareSchema(tool, canonical),
    howToSchema(tool, canonical),
    faqSchema(tool, canonical),
    breadcrumbSchema(
      [
        { name: "Home", path: "/" },
        { name: hub.name, path: hub.path },
        { name: tool.title, path: tool.path }
      ],
      canonical
    ),
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: tool.title,
      url: canonical,
      description: tool.summary,
      inLanguage: "en",
      isPartOf: { "@type": "WebSite", name: SITE.name, url: SITE.origin + "/" },
      primaryImageOfPage: { "@type": "ImageObject", url: SITE.origin + "/assets/icon-512.png" }
    }
  ];
}

export function hubSchema(hub) {
  const canonical = SITE.origin + hub.path;
  const tools = toolsForHub(hub);

  return [
    {
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      name: `${hub.name} | ${SITE.name}`,
      url: canonical,
      description: hub.blurb,
      inLanguage: "en",
      isPartOf: { "@type": "WebSite", name: SITE.name, url: SITE.origin + "/" },
      mainEntity: {
        "@type": "ItemList",
        itemListElement: tools.map((t, i) => ({
          "@type": "ListItem",
          position: i + 1,
          name: t.title,
          url: SITE.origin + t.path
        }))
      }
    },
    breadcrumbSchema(
      [{ name: "Home", path: "/" }, { name: hub.name, path: hub.path }],
      canonical
    ),
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: `${SITE.name}: ${hub.name}`,
      applicationCategory: "BusinessApplication",
      applicationSubCategory: "Document conversion, fully client-side",
      operatingSystem: "Any (browser-based)",
      softwareRequirements: "A modern browser with JavaScript enabled",
      isAccessibleForFree: true,
      privacyPolicy: SITE.origin + "/privacy/",
      additionalProperty: localExecutionFacts(),
      url: canonical,
      description: hub.blurb,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD", availability: "https://schema.org/InStock" },
      featureList: tools.map((t) => t.title).join("; "),
      publisher: { "@type": "Organization", name: SITE.legalName, url: SITE.origin }
    }
  ];
}
