// Our own developer API (keys, docs, example code) is not offered to the public until this is
// switched on at build time AND staff open it in the service settings. Both default to closed.
export const DEVELOPER_API_OPEN = process.env.NEXT_PUBLIC_DEVELOPER_API_OPEN === 'true';
