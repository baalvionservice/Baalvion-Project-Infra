<?php
defined('BASEPATH') OR exit('No direct script access allowed');

// While focus mode is on, links to pages that have been set aside are taken out of every public
// page, including links typed into article text. Turning focus mode off brings them all back.
class MY_Output extends CI_Output{

	public function _display($output = ''){
		$html = $output === '' ? $this->final_output : $output;
		if(is_string($html) && class_exists('CI_Controller', false) && stripos($html, '<a ') !== false){
			$CI =& get_instance();
			if($CI && strpos((string)$CI->uri->uri_string(), 'imp-admin') !== 0){
				$html = $this->drop_set_aside_links($CI, $html);
			}
		}
		parent::_display($html);
	}

	private function drop_set_aside_links($CI, $html){
		$CI->load->model('Setting_model');
		if(!$CI->Setting_model->focus_mode_enabled()){
			return $html;
		}
		$slug = function($v){ return strtolower(str_replace(' ', '-', trim($v))); };
		$sections = array();
		foreach($CI->db->query('SELECT cat_name FROM category')->result_array() as $c){
			$sections[$slug($c['cat_name'])] = true;
		}
		$live = array();
		$posts = array();
		$rows = $CI->db->query("SELECT p.uri, c.cat_name, s.sub_cat_name FROM post p
			JOIN category c ON c.cat_id = p.cat_id JOIN sub_category s ON s.sub_cat_id = p.sub_cat_id
			WHERE p.status = 'published' AND c.cat_name <> 'cookies'")->result_array();
		foreach($rows as $r){
			$cat = $slug($r['cat_name']);
			$sub = $cat . '/' . $slug($r['sub_cat_name']);
			$live[$cat] = $live[$sub] = $live[$sub . '/' . $slug($r['uri'])] = true;
			$posts[$slug($r['uri'])] = true;
		}
		$writers = array();
		foreach($CI->db->query("SELECT slug FROM author WHERE id IN (SELECT author_id FROM post WHERE status = 'published')")->result_array() as $a){
			$writers[$slug($a['slug'])] = true;
		}
		$base = rtrim(base_url(), '/');
		$own = '#^(?:' . preg_quote($base, '#') . '|https?://(?:www\.)?imperialpedia\.com)?/#i';

		$out = preg_replace_callback('#<a\b([^>]*?)\bhref=(["\'])(.*?)\2([^>]*)>(.*?)</a>#is', function($m) use ($own, $sections, $live, $posts, $slug, $writers){
			if(!preg_match($own, $m[3])){
				return $m[0];
			}
			$path = $slug(trim(rawurldecode((string)parse_url(preg_replace($own, '/', $m[3]), PHP_URL_PATH)), '/'));
			$parts = explode('/', $path);
			$removed = in_array($parts[0], array('search', 'careers', 'submit-job-application', 'advertise', 'login', 'register', 'terms', 'term'), true)
				|| $path === 'news'
				|| ($parts[0] === 'author' && isset($parts[1]) && !isset($writers[$parts[1]]));
			// An old address of a published article still redirects to it, so it stays.
			if(!$removed && (!isset($sections[$parts[0]]) || isset($live[$path]) || isset($posts[end($parts)]))){
				return $m[0];
			}
			// Buttons, menu items and cards disappear; a link inside a sentence keeps its words.
			$is_block = preg_match('#\b(btn|pill|nav-link|dropdown-item|card)\b|-(pill|card)\b#i', $m[1] . $m[4])
				|| preg_match('#<(div|h[1-6]|img|p|article)\b#i', $m[5]);
			return $is_block ? '' : $m[5];
		}, $html);

		return $out === null ? $html : $out;
	}
}
