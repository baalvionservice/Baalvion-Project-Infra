<?php
// Homepage while the site shows only its published articles: one lead story, then each topic as a plain list.
$posts = !empty($home_posts) ? $home_posts : array();
$url_of = function ($p) { return base_url(str_replace(' ', '-', $p['cat_name'] . '/' . $p['sub_cat_name'] . '/' . $p['uri'])); };
$by_cat = array();
foreach ($posts as $p) { $by_cat[$p['cat_name']][] = $p; }
$order = array_intersect(array('seo', 'marketing', 'business', 'news'), array_keys($by_cat));
$order = array_merge($order, array_diff(array_keys($by_cat), $order));
$lead = $posts ? $posts[0] : null;
$meta_of = function ($p) { $a = post_author($p); return ($a ? $a['name'] . ' · ' : '') . max(1, (int)ceil(($p['post_chars'] / 6) / 200)) . ' min read'; };
?>
<main class="ic-home">
   <div class="ic-wrap">
      <header class="ic-intro">
         <h1>Plain-language guides to search, markets and selling online</h1>
         <p>How people find things on Google, YouTube and Instagram, how markets compete, and how to choose what to sell.</p>
      </header>

      <?php if ($lead) { ?>
      <a class="ic-lead" href="<?php echo htmlspecialchars($url_of($lead)); ?>">
         <img src="<?php echo htmlspecialchars(post_thumb($lead['post_img'], 900)); ?>" alt="" width="900" height="506" fetchpriority="high">
         <span>
            <em><?php echo htmlspecialchars(brand_name($lead['sub_cat_name'])); ?></em>
            <h2><?php echo htmlspecialchars(ucfirst($lead['post_title'])); ?></h2>
            <p><?php echo htmlspecialchars(seo_excerpt($lead['post_sample'], 180)); ?></p>
            <small><?php echo htmlspecialchars($meta_of($lead)); ?></small>
         </span>
      </a>
      <?php } ?>

      <?php foreach ($order as $cat) {
         $list = array_values(array_filter($by_cat[$cat], function ($p) use ($lead) { return !$lead || $p['post_id'] !== $lead['post_id']; }));
         if (!$list) { continue; } ?>
      <section class="ic-topic">
         <h2><?php echo htmlspecialchars(brand_name($cat)); ?></h2>
         <div class="ic-grid">
            <?php foreach ($list as $p) { ?>
            <a class="ic-item" href="<?php echo htmlspecialchars($url_of($p)); ?>">
               <img src="<?php echo htmlspecialchars(post_thumb($p['post_img'], 480)); ?>" alt="" width="480" height="270" loading="lazy">
               <em><?php echo htmlspecialchars(brand_name($p['sub_cat_name'])); ?></em>
               <h3><?php echo htmlspecialchars(ucfirst($p['post_title'])); ?></h3>
               <small><?php echo htmlspecialchars($meta_of($p)); ?></small>
            </a>
            <?php } ?>
         </div>
      </section>
      <?php } ?>
   </div>
</main>
