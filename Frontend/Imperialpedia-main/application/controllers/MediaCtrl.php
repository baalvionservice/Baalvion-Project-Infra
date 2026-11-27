<?php
defined('BASEPATH') OR exit('No direct script access allowed');

// Only reached for an uploads address with no file behind it. A picture that was set aside is
// shown to a signed-in admin, and is put back once something public uses it again.
class MediaCtrl extends CI_Controller {

	public function set_aside_file(){
		$this->load->library('media_set_aside');
		$rel = rawurldecode(preg_replace('#^uploads/#', '', $this->uri->uri_string()));
		if(!$this->media_set_aside->is_media_path($rel) || !is_file($this->media_set_aside->held_path($rel))){
			gone_page();
		}
		$this->load->library('session');
		if(!empty($this->session->userdata('username'))){
			$this->send($this->media_set_aside->held_path($rel));
		}
		if((!focus_on() || $this->media_set_aside->is_public($rel)) && $this->media_set_aside->restore($rel)){
			$this->send(FCPATH . 'uploads/' . $rel);
		}
		gone_page();
	}

	private function send($file){
		$type = mime_content_type($file);
		header('Content-Type: ' . ($type ? $type : 'application/octet-stream'));
		header('Content-Length: ' . filesize($file));
		header('Cache-Control: private, no-store');
		header('X-Content-Type-Options: nosniff');
		readfile($file);
		exit;
	}
}
