<?php
defined('BASEPATH') OR exit('No direct script access allowed');

/**
 * Command line only:
 *   php index.php cli/setaside preview   count what would move
 *   php index.php cli/setaside run       move pictures nothing public uses out of public view
 *   php index.php cli/setaside restore   put every one of them back
 */
class Setaside extends CI_Controller {

	public function __construct(){
		parent::__construct();
		if(!is_cli()){
			show_404();
		}
		$this->load->library('media_set_aside');
	}

	public function preview(){
		$by = array();
		foreach($this->media_set_aside->candidates() as $rel){
			$folder = dirname($rel);
			$by[$folder] = isset($by[$folder]) ? $by[$folder] + 1 : 1;
		}
		echo 'would move ' . array_sum($by) . ' files ' . json_encode($by) . PHP_EOL;
	}

	public function run(){
		echo 'moved ' . $this->media_set_aside->move_out() . ' files' . PHP_EOL;
	}

	public function restore(){
		echo 'restored ' . $this->media_set_aside->restore_all() . ' files' . PHP_EOL;
	}
}
