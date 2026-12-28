<?php
/**
 * Plugin Name: Z7 · Funil seguro
 * Description: O contato dos formulários do site entra no Funil do app com o acesso do próprio site e com limite de envios.
 *
 * (27/12/2026) O snippet "Formulário do site no Funil" e o plugin do site novo mandam o contato direto para o banco do
 * app. Este arquivo pega esse envio no caminho: conta no limite e grava com o acesso do site. Os dois continuam iguais.
 * Passou do limite: o e-mail do formulário sai do mesmo jeito, só não entra no Funil.
 */
if (!defined('ABSPATH')) exit;

add_filter('pre_http_request', function ($pronto, $args, $url) {
	if ($pronto !== false || strpos((string) $url, 'https://firestore.googleapis.com/v1/projects/z7-funil-e-repasse/databases/(default)/documents/leads?') !== 0) return $pronto;
	$arq = ABSPATH . 'previas-api/site-comum.php';
	if (strtoupper((string) ($args['method'] ?? '')) !== 'POST' || !is_file($arq)) return $pronto;
	require_once $arq;
	if (!z7s_pronto()) return $pronto; // o acesso do site ainda não foi criado: segue como antes
	$campos = (json_decode((string) ($args['body'] ?? ''), true) ?: [])['fields'] ?? null;
	if (!is_array($campos)) return $pronto;
	if (!z7s_dentro_do_limite('lead')) return new WP_Error('z7_limite', 'Muitos envios agora.');
	[$st, $txt] = z7s_criar('leads', $campos);
	// (28/12/2026) as regras de antes só aceitam o contato sem o acesso do site: enquanto não forem trocadas, vai como antes
	if ($st === 403) return $pronto;
	if ($st !== 200) error_log('Z7: o contato do site não entrou no Funil (HTTP ' . $st . ')');
	return ['headers' => [], 'body' => $txt, 'response' => ['code' => $st, 'message' => ''], 'cookies' => [], 'filename' => null];
}, 10, 3);
