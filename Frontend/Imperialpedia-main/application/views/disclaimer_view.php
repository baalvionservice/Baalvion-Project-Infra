<link rel="stylesheet" type="text/css" href="<?php echo base_url()?>assets/css/blog-det.css" /> 
<style>.sub-text{color:#fff;padding-top:8vw;font-family:"Oswald",Sans-serif;font-weight:400}.pivacy{color:#191919!important}</style>

<!-- heading section  -->
<section style="background-color: #000;height: 20vw;">
   <div class="text-center sub-text h1">Disclaimer</div>
</section>
<!-- body text sections  -->
<div class="container my-4 pivacy">
   <h1 class="text-dark text-center">Disclaimer</h1>
   <p class="text-center">Last updated: October 2, 2026</p>

   <p>Please read this before acting on anything you find on Imperialpedia.</p>

   <h3>General information only</h3>
   <?php if(focus_on()): ?>
<p>Our articles explain topics in search engine optimisation, marketing and online business. They are written to help you understand a subject, not to tell you what to do in your own situation. Nothing on the site is financial, investment, legal or tax advice, and nothing creates a professional relationship between you and us.</p>
<?php else: ?>
<p>Our articles explain topics in insurance, marketing, SEO, internet technology, digital tools and business. They are written to help you understand a subject, not to tell you what to do in your own situation. Nothing on the site is financial, investment, legal, tax or insurance advice, and nothing creates a professional relationship between you and us.</p>
<?php endif; ?>

   <?php if(!focus_on()): ?>
   <h3>Insurance and money decisions</h3>
   <p>Insurance products, premiums, exclusions, tax rules and regulations differ between providers, change over time and depend on your circumstances. Our insurance articles describe how things generally work. Before you buy a policy or make a financial decision, read the provider&rsquo;s own documents and speak to a licensed adviser or the insurer directly.</p>
<?php endif; ?>

   <h3>Earnings and business results</h3>
   <?php if(focus_on()): ?>
<p>Some of our articles discuss ways people try to earn money, such as running an online store. We cannot promise that you will earn anything by following them. Results depend on your skills, effort, market, timing and luck, and many people earn little or nothing. Any figures in an article are examples or estimates, not a guarantee or a typical outcome.</p>
<?php else: ?>
<p>Some of our marketing and online-business articles discuss ways people try to earn money, such as affiliate marketing, influencer work or running an online store. We cannot promise that you will earn anything by following them. Results depend on your skills, effort, market, timing and luck, and many people earn little or nothing. Any figures in an article are examples or estimates, not a guarantee or a typical outcome.</p>
<?php endif; ?>

   <h3>SEO and search rankings</h3>
   <p>Search engines such as Google change their systems often and do not publish all of their rules. Our SEO articles share what we understand about them and what has worked in our experience. They cannot guarantee a ranking, traffic or revenue, and following them can never be certain to produce a particular result.</p>

   <h3>Software and product mentions</h3>
   <p>When we write about software, tools or services, we describe them from our own research and use. Features, prices and policies can change without notice, so check the maker&rsquo;s website before you decide. Product names and logos belong to their owners, and we are not affiliated with them unless we say so. If we ever include affiliate links or sponsored content, we will label them clearly.</p>

   <h3>Accuracy</h3>
   <p>We try to keep articles accurate and up to date, but we cannot promise they are complete or free of mistakes. If you spot an error, email <a href="mailto:advimperialpedia@gmail.com">advimperialpedia@gmail.com</a> and we will look into it.</p>

   <h3>Authors&rsquo; views</h3>
   <p>Each article is written by the author named on it. Opinions in an article are the author&rsquo;s own judgement on the topic and are not guarantees or recommendations for your particular case.</p>

   <h3>Advertising and external links</h3>
   <p>We have applied to show ads through Google AdSense. An ad on the site is placed by an advertising system, not chosen by our writers, and is not an endorsement. Links to other websites are provided for convenience. We do not control those sites and are not responsible for their content.</p>

   <h3>Using the site at your own risk</h3>
   <p>You are responsible for how you use the information on the site. To the extent the law allows, we are not liable for any loss or harm that results from relying on it. For more, see our <a href="<?php echo base_url()?>terms-use">Terms of Use</a> and <a href="<?php echo base_url()?>privacy-policy">Privacy Policy</a>.</p>

   <h3>Contact</h3>
   <p>Questions about this disclaimer: <a href="mailto:advimperialpedia@gmail.com">advimperialpedia@gmail.com</a>.</p>
</div>
