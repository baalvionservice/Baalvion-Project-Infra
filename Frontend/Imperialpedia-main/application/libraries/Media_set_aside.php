<?php
defined('BASEPATH') OR exit('No direct script access allowed');

// Pictures that nothing public uses are moved to uploads/_set_aside, which .htaccess never serves.
// Nothing is deleted. A picture goes back by itself the first time it is asked for after the
// article using it is published again (see MediaCtrl).
class Media_set_aside {

	const FOLDERS = array('post', 'post/thumbs', 'editor', 'subcategory', 'author');

	private $CI;
	private $public = null;

	public function __construct(){
		$this->CI =& get_instance();
		$this->CI->load->database();
	}

	public function held_path($rel){
		return FCPATH . 'uploads/_set_aside/' . $rel;
	}

	public function is_media_path($rel){
		return strpos($rel, '..') === false
			&& preg_match('#^(?:post|post/thumbs|editor|subcategory|author)/[^/\\\\]+$#', $rel) === 1;
	}

	// Files nothing public refers to. Author pictures are only moved when a hidden author owns them.
	public function candidates(){
		$public = $this->public_files();
		$hidden_authors = $this->hidden_author_files();
		$out = array();
		foreach(self::FOLDERS as $folder){
			foreach((array)glob(FCPATH . 'uploads/' . $folder . '/*') as $file){
				$name = basename($file);
				$rel = $folder . '/' . $name;
				if(!is_file($file) || $name === 'index.html' || $name[0] === '.'){
					continue;
				}
				if($folder === 'author' && !isset($hidden_authors[$rel])){
					continue;
				}
				if(!$this->is_public($rel, $public)){
					$out[] = $rel;
				}
			}
		}
		return $out;
	}

	public function move_out(){
		$moved = 0;
		foreach($this->candidates() as $rel){
			$moved += $this->move(FCPATH . 'uploads/' . $rel, $this->held_path($rel)) ? 1 : 0;
		}
		return $moved;
	}

	public function restore($rel){
		return is_file($this->held_path($rel)) && $this->move($this->held_path($rel), FCPATH . 'uploads/' . $rel);
	}

	public function restore_all(){
		$moved = 0;
		foreach(self::FOLDERS as $folder){
			foreach((array)glob($this->held_path($folder) . '/*') as $file){
				$moved += (is_file($file) && $this->restore($folder . '/' . basename($file))) ? 1 : 0;
			}
		}
		return $moved;
	}

	public function is_public($rel, $public = null){
		$public = $public === null ? $this->public_files() : $public;
		if(isset($public[$rel])){
			return true;
		}
		// A thumbnail is public when the picture it was made from is.
		if(strpos($rel, 'post/thumbs/') === 0){
			$name = preg_replace('/^\d+-/', '', pathinfo($rel, PATHINFO_FILENAME));
			return isset($public['thumb:' . $name]);
		}
		return false;
	}

	private function move($from, $to){
		if(!is_dir(dirname($to)) && !mkdir(dirname($to), 0755, true)){
			return false;
		}
		return !file_exists($to) && rename($from, $to);
	}

	private function add(&$set, $folder, $name){
		$name = basename(trim((string)$name));
		if($name === ''){
			return;
		}
		$set[$folder . '/' . $name] = true;
		if($folder === 'post'){
			$set['thumb:' . preg_replace('/[^A-Za-z0-9_.-]/', '_', pathinfo($name, PATHINFO_FILENAME))] = true;
		}
	}

	// Every "uploads/..." picture mentioned inside a piece of text.
	private function add_from_text(&$set, $text){
		$pattern = '#uploads/(post/thumbs|post|editor|subcategory|author)/([^"\'<>?\#()\r\n]+?\.(?:jpe?g|png|webp|gif|svg|avif))#i';
		if(preg_match_all($pattern, (string)$text, $m, PREG_SET_ORDER)){
			foreach($m as $x){
				$this->add($set, $x[1], rawurldecode($x[2]));
			}
		}
	}

	private function rows($sql){
		return $this->CI->db->query($sql)->result_array();
	}

	private function public_files(){
		if($this->public !== null){
			return $this->public;
		}
		$set = array();
		$live_posts = "SELECT * FROM post WHERE status = 'published'";
		foreach($this->rows($live_posts) as $r){
			$this->add($set, 'post', $r['post_img']);
			$this->add_from_text($set, $r['post_desc']);
		}
		$live_subs = "SELECT * FROM sub_category WHERE sub_cat_id IN (SELECT sub_cat_id FROM post WHERE status = 'published')";
		foreach($this->rows($live_subs) as $r){
			$this->add($set, 'subcategory', isset($r['sub_cat_image']) ? $r['sub_cat_image'] : '');
			$this->add($set, 'author', isset($r['author_img']) ? $r['author_img'] : '');
			$this->add($set, 'subcategory', isset($r['author_img']) ? $r['author_img'] : '');
			$this->add_from_text($set, implode(' ', $r));
		}
		foreach($this->rows('SELECT * FROM author WHERE id IN (SELECT author_id FROM post WHERE status = \'published\')') as $r){
			$this->add_from_text($set, implode(' ', $r));
		}
		foreach(array('site_setting', 'meta', 'quots', 'category') as $table){
			if($this->CI->db->table_exists($table)){
				foreach($this->rows('SELECT * FROM `' . $table . '`') as $r){
					$this->add_from_text($set, implode(' ', $r));
				}
			}
		}
		// Pictures written straight into a page template.
		foreach(array_merge((array)glob(APPPATH . 'views/*.php'), (array)glob(APPPATH . 'views/*/*.php'), (array)glob(APPPATH . 'helpers/*.php')) as $file){
			$this->add_from_text($set, file_get_contents($file));
		}
		return $this->public = $set;
	}

	private function hidden_author_files(){
		$set = array();
		foreach($this->rows('SELECT * FROM author WHERE id NOT IN (SELECT author_id FROM post WHERE status = \'published\' AND author_id IS NOT NULL)') as $r){
			$this->add_from_text($set, implode(' ', $r));
		}
		return $set;
	}
}
