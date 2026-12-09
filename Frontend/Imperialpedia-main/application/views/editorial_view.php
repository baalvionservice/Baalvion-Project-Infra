<link rel="stylesheet" type="text/css" href="<?php echo base_url()?>assets/css/blog-det.css" />



<style>

    .sub-text {

    color: #fff;

    padding-top: 8vw;

    font-family: "Oswald",Sans-serif;

    font-weight: 400;

}

</style>



<!-- heading section  -->
<section style="background-color: #000;height: 20vw;">
   <h1 class="text-center sub-text">Editorial Policy</h1>
</section>
<!-- body text sections  -->
<div class="container my-4 pivacy">
   <p>Imperialpedia publishes guides and explainers on <?php echo focus_on() ? 'SEO, marketing and online business' : 'finance, insurance, marketing, SEO, internet technology and digital tools'; ?>. This page explains how we decide what to publish and what we do to keep it useful and accurate.</p>

   <h3>Our principles</h3>
   <p><strong>Clear:</strong> We explain topics in plain language so that a beginner can follow them and an experienced reader can still find them useful.</p>
   <p><strong>Independent:</strong> Articles are written to inform, not to push a product, a company or a political or economic viewpoint. Where we compare options, we say what each is good and not so good at.</p>
   <p><strong>Accurate:</strong> We check facts, figures and names against reliable sources before publishing, and we update articles when things change. Our content is general information and can contain mistakes, so we correct them when readers point them out.</p>
   <p><strong>Respectful:</strong> Our content should be fair and respectful to readers of every background.</p>

   <h3>Who writes the articles</h3>
   <p>Each article is written by a named author, shown at the top of the page with a link to their profile. Authors write in the areas they work in: for example, our SEO articles are written by our SEO writers<?php echo focus_on() ? '' : ' and our insurance articles by our finance contributor'; ?>. You can see everyone on our <a href="<?php echo base_url()?>author">writers page</a>, with their role and experience.</p>

   <h3>How articles are produced</h3>
   <p>An author researches a topic, drafts the article and checks the facts and figures it contains. The published date is shown on every page. When we make a significant update, the page shows the updated date.</p>

   <h3>Corrections</h3>
   <p>If you think something on the site is wrong, email <a href="mailto:advimperialpedia@gmail.com">advimperialpedia@gmail.com</a> or use the <a href="<?php echo base_url()?>contact">Contact</a> page. We look into each report and fix confirmed errors as soon as we can.</p>

   <h3>Not professional advice</h3>
   <p>Our articles are for general information only. They are not <?php echo focus_on() ? 'financial, legal or tax' : 'financial, legal, tax or insurance'; ?> advice, and you should speak to a qualified professional before making a decision. See our <a href="<?php echo base_url()?>disclaimer">Disclaimer</a>.</p>

   <h3>Advertising and sponsorship</h3>
   <p>Advertising, sponsored content and affiliate links are handled separately from editorial decisions. Any sponsored content is labelled as such. <?php if(focus_on()): ?><a href="<?php echo base_url()?>contact">Contact us</a> for details.<?php else: ?>See the <a href="<?php echo base_url()?>advertise">Advertise</a> page for details.<?php endif; ?></p>
</div>
