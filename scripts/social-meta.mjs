const base='https://www.imagesplit.online';
const escapeAttribute=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

// Callers pass raw text strings from the locale catalogs. Escape
// only at this HTML boundary so the card text matches the page's native copy.
export function socialMeta({title,description,image='split',imageAlt}){
  const imageUrl=`${base}/social/${image}-preview.jpg`;
  const properties={
    'og:site_name':'ImageSplit','og:image':imageUrl,'og:image:type':'image/jpeg',
    'og:image:width':'1200','og:image:height':'630','og:image:alt':imageAlt
  };
  const names={
    'twitter:card':'summary_large_image','twitter:image':imageUrl,
    'twitter:image:alt':imageAlt,'twitter:title':title,'twitter:description':description
  };
  return Object.entries(properties).map(([key,value])=>`<meta property="${key}" content="${escapeAttribute(value)}">`).join('')
    +Object.entries(names).map(([key,value])=>`<meta name="${key}" content="${escapeAttribute(value)}">`).join('');
}

// The graph describes the visible tool and its free browser application. It
// intentionally has no reviews, OS support list or eligibility assumptions.
export function applicationGraph({path,lang,title,description,applicationName,browserRequirements,languages}){
  const url=base+path,pageId=url+'#webpage',applicationId=url+'#application';
  return {'@context':'https://schema.org','@graph':[
    {'@type':'WebSite','@id':base+'/#website',name:'ImageSplit',url:base+'/',inLanguage:languages},
    {'@type':'WebPage','@id':pageId,url,name:title,description,inLanguage:lang,isPartOf:{'@id':base+'/#website'},mainEntity:{'@id':applicationId}},
    {'@type':'WebApplication','@id':applicationId,name:applicationName,url,description,inLanguage:lang,mainEntityOfPage:{'@id':pageId},applicationCategory:'MultimediaApplication',browserRequirements,isAccessibleForFree:true,offers:{'@type':'Offer',price:'0',priceCurrency:'USD'}}
  ]};
}

export const schemaMarkup=data=>`<script type="application/ld+json">${JSON.stringify(data).replace(/</g,'\\u003c')}</script>`;
