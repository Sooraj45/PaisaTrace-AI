import React from "react";
import storefronts from "./demo-storefronts.json";

const counterPhotos = import.meta.glob<string>("./counter-*.jpg", {eager:true, import:"default"});
export default function StorePhoto({shop,photo,products}:{shop:string;photo?:string;products:string[]}){
  let kind: keyof typeof storefronts = "general";
  if(/handloom|sari|saree/i.test(shop))kind="handloom";
  else if(/fabric|textile|cloth/i.test(shop))kind="fabric";
  else if(/masal|spice/i.test(shop))kind="spice";
  else if(/stationery|stationary|book/i.test(shop))kind="stationery";
  else if(/mobile|phone|electronic/i.test(shop))kind="mobile";
  const counter = !photo && products.includes("UPI Sticker") && products.includes("Sound Box");
  const title = photo ? "Storefront of "+shop : counter ? "Illustrative shop counter with a physical UPI QR stand and sound box" : "Illustrative shopfront";
  return <figure className={"cl-store-photo"+(counter?" cl-counter-photo":"")}>
    <img src={photo || (counter ? counterPhotos["./counter-"+kind+".jpg"] : storefronts[kind])} alt={title}/>
    <figcaption>{photo?"Store photo":counter?"Demo store photo · UPI QR stand and sound box":"Demo store photo"}</figcaption>
  </figure>;
}
