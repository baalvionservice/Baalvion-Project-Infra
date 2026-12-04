import { site } from '@/config/site';

/** Who runs this site and how to reach them. Shown on the contact and policy pages. */
export function Operator() {
  return (
    <>
      <h2>Who we are</h2>
      <p>
        {site.name} is operated by <b>{site.company}</b>, a company incorporated in India.<br />
        CIN {site.cin} · GSTIN {site.gstin}
      </p>
      <p><b>Registered office:</b> {site.registeredOffice}</p>
      <p><b>Operating office:</b> {site.operatingOffice}</p>
      <p>
        <b>Phone:</b> <a href={`tel:${site.phone.replace(/ /g, '')}`}>{site.phone}</a><br />
        <b>Email:</b> <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>
      </p>
    </>
  );
}
