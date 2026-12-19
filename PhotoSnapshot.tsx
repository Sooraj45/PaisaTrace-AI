import React, {lazy, Suspense} from "react";

const StorePhoto=lazy(()=>import("./StorePhoto"));

export type PhotoSnapshot =
  | {kind:"photo";src:string}
  | {kind:"demo";shop:string;products:string[]}
  | {kind:"none"};

export function ComparisonPhoto({side,snapshot}:{side:"before"|"after";snapshot:PhotoSnapshot}) {
  const before=side==="before";
  return <div data-side={side} className="ops-comparison-side">
    <h3>{before?"Before":"After"}</h3>
    {snapshot.kind==="photo" && <figure><img src={snapshot.src} alt={before?"Previous store photo":"New store photo"}/><figcaption>Store photo</figcaption></figure>}
    {snapshot.kind==="demo" && <Suspense fallback={<p role="status">Loading demo photo…</p>}>
      <StorePhoto shop={snapshot.shop} products={snapshot.products}/>
    </Suspense>}
    {snapshot.kind==="none" && <p className="ops-photo-missing">{before?"No previous photo":"No photo saved"}</p>}
  </div>;
}
