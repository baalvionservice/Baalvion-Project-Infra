import { Link, useLocation } from "react-router";
import MainLayout from "@/components/layout/MainLayout";
import PageSeo from "@/components/seo/PageSeo";
import PageHeader from "@/components/directory/PageHeader";
import { Button } from "@/components/ui/button";

const NotFound = () => {
  const location = useLocation();

  return (
    <MainLayout>
      <PageSeo title="Page not found | Baalvion Insiders" description="This page does not exist." path={location.pathname} noIndex />
      <PageHeader title="Page not found" lede="The address may be wrong, or the page has moved." crumbs={[{ label: "Home", to: "/" }, { label: "Not found" }]} />
      <div className="container mx-auto px-4 py-10 max-w-6xl flex flex-wrap gap-3">
        <Button asChild><Link to="/investors">Search investors</Link></Button>
        <Button variant="outline" asChild><Link to="/">Go to the home page</Link></Button>
      </div>
    </MainLayout>
  );
};

export default NotFound;
