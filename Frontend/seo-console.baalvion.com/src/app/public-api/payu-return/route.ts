// PayU sends the buyer back with a form post. Nothing in it is trusted; the page reads the
// order's real state from the service.
const back = () => new Response(null, { status: 303, headers: { location: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/billing?paid=check` } });

export const POST = back;
// Someone reloading or returning by a plain link lands in the same place.
export const GET = back;
