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
   <h1 class="text-center sub-text"><?php echo focus_on() ? 'About Imperialpedia' : 'About Us Imperialpedia'; ?></h1>
</section>
<!-- body text sections  -->
<div class="container my-4 pivacy">
   <?php if(focus_on()): ?>
<p>Imperialpedia is an independent information site that explains search engine optimisation, market competition and online business topics in plain language. It was founded in 2022 and is based in Bangalore, India. The aim is simple: when you search for a topic, you should find a clear, readable page that explains it without jargon or filler.</p>
<?php else: ?>
<p>Imperialpedia is an independent information site that explains finance, business and technology topics in plain language. It was founded in 2022 and is based in Bangalore, India. The aim is simple: when you search for a topic, you should find a clear, readable page that explains it without jargon or filler.</p>
<?php endif; ?>

   <h2>What you will find here</h2>
   <p>The site is organised into topic sections, each with its own guides and explainers:</p>
   <?php if(focus_on()): ?>
<ul>
      <li><strong>SEO</strong> &ndash; keyword research, search ranking factors, and how search works on Google, YouTube and Instagram.</li>
      <li><strong>Marketing</strong> &ndash; competition and market structures, such as oligopoly and monopolistic competition.</li>
      <li><strong>Business</strong> &ndash; practical guidance on choosing what to sell and building an online store.</li>
   </ul>
<?php else: ?>
<ul>
      <li><strong>Marketing</strong> &ndash; competition and market structures, affiliate and influencer marketing, and practical guides for growing an online business.</li>
      <li><strong>SEO</strong> &ndash; keyword research, search ranking factors and how search engines evaluate websites.</li>
      <li><strong>Insurance</strong> &ndash; guides that explain how different types of cover work and what to consider before choosing one.</li>
      <li><strong>Editor</strong> &ndash; comparisons and guides for creative and productivity software.</li>
      <li><strong>Internet</strong> &ndash; hosting, content delivery and the technology behind websites.</li>
      <li><strong>News</strong> &ndash; reporting and analysis on business, online-store building and related topics.</li>
   </ul>
<?php endif; ?>
   <?php if(focus_on()): ?>

<?php else: ?>
<p>We also maintain a <a href="<?php echo base_url()?>terms/a">glossary of business and finance terms</a>, which we add to over time, and a <a href="<?php echo base_url()?>search">site search</a> to help you find a topic quickly.</p>
<?php endif; ?>

   <h2>How we write</h2>
   <p>Each page is written to answer one question properly. We prefer a clear explanation to a long one, and we avoid stretching an article just to make it look bigger. Where something is a matter of opinion or depends on your circumstances, we say so rather than presenting it as fact.</p>
   <p>Our <a href="<?php echo base_url()?>editorial-policy">Editorial Policy</a> sets out the principles we follow: being empowering, unbiased, accurate and inclusive. Authors are listed on our <a href="<?php echo base_url()?>author">writers page</a> so you can see who is behind the content you read.</p>

   <h2>Corrections and feedback</h2>
   <p>Mistakes happen, and we would rather fix them than leave them. If you spot an error or an out-of-date detail, use the correction option on the article, or reach us through the <a href="<?php echo base_url()?>contact">Contact</a> page. We review reports and update the page when a correction is warranted.</p>

   <h2>Important to know</h2>
   <?php if(focus_on()): ?>
<p>Imperialpedia is an information resource, not an advisory service. Nothing on the site is financial, legal or tax advice, and you should speak to a qualified professional before acting on any of it. Our <a href="<?php echo base_url()?>disclaimer">Disclaimer</a> and <a href="<?php echo base_url()?>privacy-policy">Privacy Policy</a> explain this and how we handle your data.</p>
<?php else: ?>
<p>Imperialpedia is an information resource, not an advisory service. Nothing on the site is financial, legal, tax or insurance advice, and you should speak to a qualified professional before acting on any of it. Our <a href="<?php echo base_url()?>disclaimer">Disclaimer</a> and <a href="<?php echo base_url()?>privacy-policy">Privacy Policy</a> explain this and how we handle your data.</p>
<?php endif; ?>

   <h2>Work with us</h2>
   <?php if(focus_on()): ?>
<p>Interested in advertising or writing for the site? Get in touch through <a href="<?php echo base_url()?>contact">Contact</a>.</p>
<?php else: ?>
<p>Interested in advertising, writing for the site, or joining the team? Visit our <a href="<?php echo base_url()?>advertise">Advertise</a> and <a href="<?php echo base_url()?>careers">Careers</a> pages, or get in touch through <a href="<?php echo base_url()?>contact">Contact</a>.</p>
<?php endif; ?>
</div>