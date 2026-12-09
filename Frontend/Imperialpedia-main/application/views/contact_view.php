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
   <h1 class="text-center sub-text">GET IN TOUCH WITH IMPERIALPEDIA</h1>
</section>
<!-- body text sections  -->
<div class="container my-4 pivacy">
   <p>We read every message and reply as soon as we can. The quickest way to reach us is by email or phone.</p>

   <h2>Contact details</h2>
   <p>
      <strong>Email:</strong> <a href="mailto:advimperialpedia@gmail.com">advimperialpedia@gmail.com</a><br>
      <strong>Phone:</strong> <a href="tel:+918951284770">+91 89512 84770</a>
   </p>

   <h2>Report a correction</h2>
   <p>If you find a factual error, an outdated detail or a typo in an article, email us the page address and what should be changed. We check each report and update the article when the correction is confirmed.</p>

   <h2>Suggest a topic or send feedback</h2>
   <p>Tell us what you would like us to cover, or what we could explain better. Suggestions help us decide what to write next.</p>

   <h2>Advertising and partnerships</h2>
   <?php if(focus_on()): ?>
<p>For advertising, sponsorship or partnership enquiries, email us at the address above.</p>
<?php else: ?>
<p>For advertising, sponsorship or partnership enquiries, see our <a href="<?php echo base_url()?>advertise">Advertise</a> page or email us at the address above.</p>
<?php endif; ?>

   <h2>Writing for Imperialpedia</h2>
   <?php if(focus_on()): ?>
<p>If you are interested in contributing, email us a short introduction, your area of expertise and a sample of your work. We cannot reply to every submission individually.</p>
<?php else: ?>
<p>If you are interested in contributing, email us a short introduction, your area of expertise and a sample of your work. You can also see current openings on our <a href="<?php echo base_url()?>careers">Careers</a> page. We cannot reply to every submission individually.</p>
<?php endif; ?>

   <h2>Privacy and permissions</h2>
   <p>Details of how we handle personal information are in our <a href="<?php echo base_url()?>privacy-policy">Privacy Policy</a>. To ask about republishing or quoting our content, please email us first.</p>
</div>
