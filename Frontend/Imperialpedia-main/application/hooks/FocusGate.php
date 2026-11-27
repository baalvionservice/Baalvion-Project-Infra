<?php
defined('BASEPATH') OR exit('No direct script access allowed');

// While focus mode is on, search, the glossary, visitor accounts, careers, advertising and the
// news listing are removed. Checked by controller, so every address for them is covered.
// All of it comes back when focus mode is switched off.
class FocusGate {

	public function run(){
		if(is_cli()){
			return;
		}
		$CI =& get_instance();
		$class = strtolower($CI->router->class);
		$method = strtolower($CI->router->method);
		$whole = array('searchctrl', 'newsctrl', 'careersctrl', 'advertisectrl', 'termsctrl', 'termctrl', 'google_loginctrl');
		$set_aside = in_array($class, $whole, true)
			|| ($class === 'userctrl' && !in_array($method, array('new_subscriber', 'new_comment', 'signout'), true))
			|| ($class === 'pollctrl' && $method === 'dp_proxy')
			|| ($class === 'postsctrl' && $method === 'index');
		if($set_aside && focus_on()){
			gone_page();
		}
	}
}
