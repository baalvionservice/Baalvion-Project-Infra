<?php

defined('BASEPATH') or exit('No direct script access allowed');



class PostsCtrl extends CI_Controller{ 
	public function __construct(){ 
		parent::__construct(); 
		$this->load->model('Category_model'); 
		$this->load->model('SubCategory_model'); 
		$this->load->model('Meta_model');  
		$this->load->model('Post_model'); 
		$this->load->model('Quots_model'); 
		$this->load->library('session'); 
		$this->load->model('Setting_model');
		$this->forward_moved_address();
		// Section switched off in the admin panel: 410 so search engines drop it.
		if($this->uri->segment(1) === 'cookies' && !$this->Setting_model->cookies_section_enabled()){
			$this->output->set_status_header(410);
			$this->output->set_header('X-Robots-Tag: noindex');
			$this->output->set_content_type('text/plain', 'utf-8');
			$this->output->set_output("410 Gone\n")->_display();
			exit;
		}
		if($this->Setting_model->focus_mode_enabled() && $this->uri->total_segments() === 2
			&& empty($this->SubCategory_model->get_subcat_details(str_replace('-', ' ', $this->uri->segment(2))))
			&& empty($this->Post_model->get_post_by_url($this->uri->segment(2)))){
			$this->gone();
			$this->output->_display();
			exit;
		}
	} 



	// Addresses that were renamed. Each one forwards only once the new address exists in the database,
	// so this code can be deployed before or after the rename.
	private function forward_moved_address(){
		$moved = array(
			'which-type-of-pricing-strategy-is-followed-in-an-oligopoly' => 'marketing/oligopoly/pricing-strategies',
			'profitable-product-to-sell' => 'business/online-store/choose-a-product-to-sell',
			'link-your-instagram-to-your-website' => 'seo/instagram-seo/rank-your-instagram-account',
			'erase-your-doubts-with-our-faqs' => 'seo/instagram-seo/instagram-seo-faq',
			'complete-seo-guide' => 'seo/seo-periodic-table/on-page-vs-off-page-seo',
			'seo-result' => 'seo/web-seo/how-long-does-seo-take',
			'youtube-seo-strategy' => 'seo/youtube-seo/youtube-seo-tips',
			'youtube-seo-and-google-seo-difference' => 'seo/youtube-seo/youtube-seo-vs-google-seo',
		);
		$last = strtolower((string)$this->uri->segment($this->uri->total_segments()));
		if(isset($moved[$last]) && $this->db->get_where('post', array('uri' => basename($moved[$last]), 'status' => 'published'))->num_rows() > 0){
			redirect(base_url($moved[$last]), 'location', 301);
		}
		if($this->uri->uri_string() === 'news/building-an-online-store'
			&& $this->db->get_where('sub_category', array('sub_cat_name' => 'online store'))->num_rows() > 0){
			redirect(base_url('business/online-store'), 'location', 301);
		}
	}

	private function gone(){
		$this->output->set_status_header(410);
		$this->output->set_header('X-Robots-Tag: noindex');
		$this->output->set_output('<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Page removed - Imperialpedia</title></head><body style="font-family:sans-serif;max-width:560px;margin:15vh auto;padding:0 20px"><h1>This page has been removed</h1><p>The page you are looking for no longer exists. <a href="' . htmlspecialchars(base_url()) . '">Go to the Imperialpedia homepage</a>.</p></body></html>');
	}

	// Most article categories share one reading layout; only these keep a template of their own.
	private function article_view($seg1){
		$own = array('news', 'cookies', 'attorney', 'online-education');
		if(in_array($seg1, $own, true) && file_exists(APPPATH.'views/'.$seg1.'_details_view.php')){
			return $seg1.'_details_view';
		}
		return 'article_details_view';
	}

	private function slugify($v){
		return strtolower(str_replace(' ', '-', trim($v)));
	}

	// The one real URL for a post is /category/sub-category/post, the same shape the sitemap lists.
	private function canonical_post_path($post){
		$row = $this->db->select('c.cat_name, s.sub_cat_name')
			->from('post p')
			->join('category c', 'c.cat_id = p.cat_id')
			->join('sub_category s', 's.sub_cat_id = p.sub_cat_id')
			->where('p.post_id', $post['post_id'])
			->get()->row_array();
		if(empty($row)){
			return null;
		}
		return $this->slugify($row['cat_name']) . '/' . $this->slugify($row['sub_cat_name']) . '/' . $this->slugify($post['uri']);
	}

	private function redirect_to_canonical($path){
		if(trim(uri_string(), '/') === $path){
			return false;
		}
		redirect(base_url($path), 'location', 301);
		return true;
	}

	public function index(){ 
		$this->load->view('includes/header'); 
		$this->load->view('seo_view'); 
		$this->load->view('includes/footer'); 
	}

	public function posts(){ 
	    $pg_url = str_replace('-',' ',$this->uri->segment(1)); 
        $title = str_replace('-',' ',$this->uri->segment(2));
		$uri= array_values(explode('/',uri_string()))[0]; 
		$data['meta'] = $this->Meta_model->meta_details(uri_string());  
		$data['quots'] = $this->Quots_model->page_wise_quots($uri); 
        $data['cat_list'] = $this->Category_model->cat_list(); 
        $data['subcat_list'] = $this->SubCategory_model->subcat_list(); 
        $data['get_subcat_list'] = $this->SubCategory_model->get_subcat_list($pg_url); 
        $data['get_subcat_info'] = $this->SubCategory_model->get_subcat_details($title); 
        $data['post'] = $this->Post_model->post_cat_subcat($title); 
		$data['comments'] = $this->Post_model->comm_list(uri_string());//for cookies and editor page 
		$this->apply_daily_date($data);
		if(!empty($this->uri->segment(1))){ 
			$seg1 = $this->uri->segment(1);
			$seg2 = $this->uri->segment(2);

			if($seg1 == 'seo' && $seg2 == 'high-traffic-niche-calculator'){   // /seo/web-seo is the real Web SEO sub-category, not the calculator
				$this->load->view('includes/header', $data); 
				$this->load->view('tools/niche_calculator_view', $data); 
				$this->load->view('includes/footer');  
				return;
			}
			if($seg1 == 'marketing' && ($seg2 == 'digital-marketing' || $seg2 == 'roas-cac-simulator')){
				$this->load->view('includes/header', $data); 
				$this->load->view('tools/roas_cac_view', $data); 
				$this->load->view('includes/footer');  
				return;
			}
			if($seg1 == 'insurance' && ($seg2 == 'health-insurance' || $seg2 == 'health-premium-estimator')){
				$this->load->view('includes/header', $data); 
				$this->load->view('tools/health_premium_view', $data); 
				$this->load->view('includes/footer');  
				return;
			}
			if($seg1 == 'internet' && ($seg2 == 'web-hosting' || $seg2 == 'server-bandwidth-sizer')){
				$this->load->view('includes/header', $data); 
				$this->load->view('tools/bandwidth_sizer_view', $data); 
				$this->load->view('includes/footer');  
				return;
			}
			if($seg1 == 'attorney' && ($seg2 == 'immigration' || $seg2 == 'golden-visa-cost-index')){
				$this->load->view('includes/header', $data); 
				$this->load->view('tools/golden_visa_view', $data); 
				$this->load->view('includes/footer');  
				return;
			}
			if(($seg1 == 'news' || $seg1 == 'tools') && $seg2 == 'whatsapp-dp-downloader'){
				$this->load->view('includes/header', $data); 
				$this->load->view('tools/whatsapp_dp_view', $data); 
				$this->load->view('includes/footer');  
				return;
			}
			if(($seg1 == 'online-education' || $seg1 == 'tools') && $seg2 == 'savings-calculator'){
				$this->load->view('includes/header', $data); 
				$this->load->view('tools/savings_calc_view', $data); 
				$this->load->view('includes/footer');  
				return;
			}
			if(($seg1 == 'editor' || $seg1 == 'tools') && $seg2 == 'credit-card-calculator'){
				$this->load->view('includes/header', $data); 
				$this->load->view('tools/credit_card_calc_view', $data); 
				$this->load->view('includes/footer');  
				return;
			}

			if(!empty($data['get_subcat_info'])){
				$on_own_category = false;
				foreach($data['get_subcat_info'] as $sc){
					if($this->slugify($sc['cat_name']) === $seg1){
						$on_own_category = true;
					}
				}
				if(!$on_own_category){
					$first = $data['get_subcat_info'][0];
					$this->redirect_to_canonical($this->slugify($first['cat_name']) . '/' . $this->slugify($first['sub_cat_name']));
				}
			}

			if(empty($data['get_subcat_info'])){
				$post_by_url = $this->Post_model->get_post_by_url($seg2);
				if(empty($post_by_url)){
					$post_by_url = $this->Post_model->get_post_by_url(str_replace('-',' ',$seg2));
				}
				if(!empty($post_by_url)){
					$canonical = $this->canonical_post_path($post_by_url[0]);
					if($canonical !== null){
						$this->redirect_to_canonical($canonical);
					}
					$data['post_details'] = $post_by_url;
					$this->load->view('includes/header', $data); 
					$this->load->view($this->article_view($seg1), $data);
					$this->load->view('includes/footer');  
					return;
				}
			}

			// Neither a sub-category nor a post: nothing real lives at this URL.
			if(empty($data['get_subcat_info']) && empty($data['post'])){
				$this->gone();
				return;
			}

			// Unknown top-level section (e.g. a URL from the retired Next.js site): 410, not a template-load 500.
			if($seg1 !== 'business' && !file_exists(APPPATH.'views/'.$seg1.'_view.php')){
				$this->gone();
				return;
			}
			$this->load->view('includes/header', $data); 
			// Every content section shares one hub layout; cookies keeps its own service page.
			$hub_sections = array('insurance','internet','marketing','news','business','attorney','online-education','editor','seo');
			$this->load->view(in_array($this->uri->segment(1), $hub_sections, true) && !empty($data['get_subcat_info']) ? 'hub_view' : $this->uri->segment(1).'_view', $data); 
			$this->load->view('includes/footer');  
		}else{ 
			redirect(base_url()); 
		} 
	}


	// Pages listed in the site_setting "daily_date_posts" (comma-separated last uri segments) show today's
	// date in place of any "October 5 2026" / "October 2026" text in their title, description and body.
	private function is_daily_page($slug){
		$this->load->model('Setting_model');
		$slugs = array_filter(array_map('trim', explode(',', $this->Setting_model->get('daily_date_posts'))));
		return in_array(strtolower($slug), array_map('strtolower', $slugs), true);
	}

	private function today_text($text){
		$months = 'January|February|March|April|May|June|July|August|September|October|November|December';
		$v = preg_replace('/\b(?:' . $months . ')\s+\d{1,2},?\s+20\d{2}\b/', date('F j Y'), $text);
		return preg_replace('/\b(?:' . $months . ')\s+20\d{2}\b/', date('F Y'), $v);
	}

	private function apply_daily_date(&$data){
		$slug = basename(uri_string());
		if(!$this->is_daily_page($slug)){ return; }
		$sets = array(
			'meta' => array('meta_title', 'meta_desc'),
			'post_details' => array('post_title', 'meta_desc', 'post_desc'),
			'get_subcat_info' => array('sub_cat_name', 'sub_cat_desc'),
		);
		foreach($sets as $key => $fields){
			if(empty($data[$key][0])){ continue; }
			foreach($fields as $f){
				if(!empty($data[$key][0][$f])){ $data[$key][0][$f] = $this->today_text($data[$key][0][$f]); }
			}
		}
		if(!empty($data['post_details'][0])){ $data['post_details'][0]['post_updated'] = date('Y-m-d H:i:s'); }
	}

	public function post(){
	    $pg_url = str_replace('-',' ',$this->uri->segment(1)); 
        $title = str_replace('-',' ',$this->uri->segment(2));
        $url = str_replace('-',' ',$this->uri->segment(3));
		$uri= array_values(explode('/',uri_string()))[0]; 
		$data['meta'] = $this->Meta_model->meta_details(uri_string());  
		$data['quots'] = $this->Quots_model->page_wise_quots($uri); 
        $data['cat_list'] = $this->Category_model->cat_list(); 
        $data['subcat_list'] = $this->SubCategory_model->subcat_list(); 
        $data['get_subcat_list'] = $this->SubCategory_model->get_subcat_list($pg_url);  //get sub-category details
        $data['get_subcat_info'] = $this->SubCategory_model->get_subcat_details($title); //get given sub-category details
        $data['post'] = $this->Post_model->post_cat_subcat($title);
        $data['post_details'] = $this->Post_model->get_post_by_url($url);
        $data['comments'] = $this->Post_model->comm_list(uri_string());
        $this->apply_daily_date($data);
		if(!empty($this->uri->segment(1))){
			if(empty($data['post_details'])){
				$this->gone();
				return;
			}
			$canonical = $this->canonical_post_path($data['post_details'][0]);
			if($canonical !== null){
				$this->redirect_to_canonical($canonical);
			}
			if($this->uri->segment(1) !== 'business' && !file_exists(APPPATH.'views/'.$this->uri->segment(1).'_details_view.php')){
				$this->gone();
				return;
			}
			$this->load->view('includes/header', $data); 
			$this->load->view($this->article_view($this->uri->segment(1))); 
			$this->load->view('includes/footer'); 
		}else{ redirect(base_url()); } 
	}




}