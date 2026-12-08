/**
 * -------------------------------------------------------------------------
 * Bitwarden Send plugin for GLPI
 * -------------------------------------------------------------------------
 *
 * LICENSE
 *
 * This file is part of Bitwarden Send.
 *
 * Bitwarden Send is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * Bitwarden Send is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU General Public License for more details.
 *
 * You should have received a copy of the GNU General Public License
 * along with Bitwarden Send. If not, see <https://www.gnu.org/licenses/>.
 * -------------------------------------------------------------------------
 *
 * @copyright Copyright (C) 2026 by IT Gouvernance.
 * @license   GPLv3+ https://www.gnu.org/licenses/gpl-3.0.html
 * @link      https://github.com/IT-Gouvernance/bitwardensend/
 * -------------------------------------------------------------------------
 */

/* global glpi_ajax_dialog, bootstrap */
(function () {
    if (window.pluginBitwardensendLoaded) {
        return;
    }
    window.pluginBitwardensendLoaded = true;

    /**
     * Open the Bitwarden Send creation dialog.
     */
    window.pluginBitwardensendDialog = function (itemtype, items_id) {
        const url = `${CFG_GLPI.root_doc}/plugins/bitwardensend/ajax/form.php`;
        // Both the glpi_ajax_dialog title and the fallback modal's <h5> insert
        // this as raw HTML, not escaped text.
        const title = '<i class="ti ti-shield-lock me-2"></i>Bitwarden Send';

        if (typeof glpi_ajax_dialog === 'function') {
            // No initialization call here: the dialog's own content (and the
            // <form> it will contain) does not exist yet at this point - the
            // AJAX request above hasn't returned. pluginBitwardensendWatch's
            // MutationObserver picks up the <form> as soon as glpi_ajax_dialog
            // inserts it, wherever that lands in the DOM.
            glpi_ajax_dialog({
                url: url,
                params: { itemtype: itemtype, items_id: items_id },
                dialogclass: 'modal-lg',
                title: title
            });
            return;
        }

        // Fallback when the GLPI dialog helper is not available.
        const id = 'plugin-bitwardensend-modal';
        const existing = document.getElementById(id);
        if (existing) {
            existing.remove();
        }

        const wrapper = document.createElement('div');
        wrapper.innerHTML = `<div class="modal fade" id="${id}" tabindex="-1">
    <div class="modal-dialog modal-lg modal-dialog-scrollable">
        <div class="modal-content">
            <div class="modal-header">
                <h5 class="modal-title">${title}</h5>
                <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
                <div class="text-center p-4"><span class="spinner-border"></span></div>
            </div>
        </div>
    </div>
</div>`;
        document.body.appendChild(wrapper.firstChild);

        const modalEl = document.getElementById(id);
        new bootstrap.Modal(modalEl).show();

        const query = `itemtype=${encodeURIComponent(itemtype)}&items_id=${encodeURIComponent(items_id)}`;
        fetch(`${url}?${query}`, { credentials: 'same-origin' })
            .then((response) => { return response.text(); })
            .then((html) => {
                modalEl.querySelector('.modal-body').innerHTML = html;
                // No explicit init call needed here: pluginBitwardensendWatch's
                // MutationObserver picks up the <form> this innerHTML
                // assignment just inserted. It does mean GLPI's own TinyMCE
                // bootstrap script for the followup field won't run in this
                // fallback (innerHTML never executes <script> tags) — it
                // stays a plain textarea here, still functional.
            })
            .catch(() => {
                modalEl.querySelector('.modal-body').innerHTML =
                    '<div class="alert alert-danger">Could not load the form.</div>';
            });
    };

    /**
     * Confirm a destructive action in a GLPI-styled modal, then submit the
     * surrounding form. Labels come from data attributes so the strings stay
     * translatable in Twig.
     *
     * Built on Bootstrap directly rather than through the core glpi_confirm()
     * helper: the markup here is the same Tabler/Bootstrap the rest of GLPI uses,
     * and the callback is guaranteed to run. To use the core helper instead,
     * replace the body with:
     *    glpi_confirm({title: title, message: message, confirm_callback: submit});
     */
    window.pluginBitwardensendConfirm = function (button) {
        const form = button.closest('form');
        if (!form) {
            return;
        }

        const title   = button.dataset.bwsTitle || 'Confirm';
        const message = button.dataset.bwsMessage || '';
        const okLabel = button.dataset.bwsConfirm || 'OK';
        const koLabel = button.dataset.bwsCancel || 'Cancel';

        const submit = function () {
            form.submit();
        };

        if (typeof bootstrap === 'undefined' || !bootstrap.Modal) {
            // No Bootstrap: better a native prompt than no confirmation at all.
            if (window.confirm(message ? `${title}\n\n${message}` : title)) {
                submit();
            }
            return;
        }

        const id = 'plugin-bitwardensend-confirm';
        const previous = document.getElementById(id);
        if (previous) {
            previous.remove();
        }

        const modalEl = document.createElement('div');
        modalEl.className = 'modal fade';
        modalEl.id = id;
        modalEl.tabIndex = -1;
        modalEl.innerHTML = `<div class="modal-dialog modal-sm modal-dialog-centered">
    <div class="modal-content">
        <div class="modal-header">
            <h5 class="modal-title"></h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
        </div>
        <div class="modal-body"></div>
        <div class="modal-footer">
            <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal"></button>
            <button type="button" class="btn btn-danger"></button>
        </div>
    </div>
</div>`;

        // textContent, not innerHTML: the labels are translated strings, not markup.
        modalEl.querySelector('.modal-title').textContent = title;
        modalEl.querySelector('.modal-body').textContent = message;

        const buttons = modalEl.querySelectorAll('.modal-footer button');
        buttons[0].textContent = koLabel;
        buttons[1].textContent = okLabel;

        document.body.appendChild(modalEl);

        const modal = new bootstrap.Modal(modalEl);
        let confirmed = false;

        buttons[1].addEventListener('click', () => {
            confirmed = true;
            modal.hide();
        });

        modalEl.addEventListener('hidden.bs.modal', () => {
            modalEl.remove();
            if (confirmed) {
                submit();
            }
        });

        modal.show();
        buttons[1].focus();
    };

    /**
     * Show only the connection fields for the selected Send driver (cli vs
     * native). Rows opt in with data-bws-driver="cli", "native", or a space
     * separated list.
     *
     * Hidden inputs are still submitted, deliberately: switching drivers to
     * look around does not wipe the other driver's settings.
     */
    window.pluginBitwardensendToggleSendDriver = function () {
        const select = document.getElementById('cfg_send_driver');
        if (!select) {
            return;
        }

        const driver = select.value;
        const rows = document.querySelectorAll('[data-bws-driver]');

        Array.prototype.forEach.call(rows, (row) => {
            const applies = row.getAttribute('data-bws-driver').split(/\s+/);
            row.style.display = applies.indexOf(driver) === -1 ? 'none' : '';
        });

        window.pluginBitwardensendUpdateRequiredFields();
    };

    /**
     * Bitwarden's own official server URLs — bitwarden.com (US) and
     * bitwarden.eu (EU) are separate deployments, an account on one does not
     * work with the other's URLs. Self-hosted (Vaultwarden, Bitwarden
     * Unified) has no fixed URLs, so "custom" just leaves the three fields
     * alone rather than clearing them.
     */
    const NATIVE_REGION_PRESETS = {
        us: {
            identity: 'https://identity.bitwarden.com',
            api: 'https://api.bitwarden.com',
            webVault: 'https://vault.bitwarden.com',
        },
        eu: {
            identity: 'https://identity.bitwarden.eu',
            api: 'https://api.bitwarden.eu',
            webVault: 'https://vault.bitwarden.eu',
        },
    };

    /**
     * Show the three URL fields only for "Self-hosted / custom" — for US/EU
     * they are a fixed, known value, not something to edit. The "pre-fills"
     * hint is the opposite: only meaningful while a preset is actually about
     * to fill something in, not once the fields are already shown for
     * editing. Hidden inputs are still submitted (same reasoning as the
     * driver toggle above), and pluginBitwardensendApplyNativeRegion() below
     * already wrote the right values into them before this ever hides them.
     */
    window.pluginBitwardensendToggleNativeRegion = function () {
        const select = document.getElementById('cfg_native_region');
        if (!select) {
            return;
        }

        const isCustom = select.value === 'custom';
        Array.prototype.forEach.call(document.querySelectorAll('[data-bws-region="custom"]'), (row) => {
            row.style.display = isCustom ? '' : 'none';
        });
        Array.prototype.forEach.call(document.querySelectorAll('[data-bws-region="preset"]'), (row) => {
            row.style.display = isCustom ? 'none' : '';
        });

        window.pluginBitwardensendUpdateRequiredFields();
    };

    /**
     * Fill the three native driver URL fields from the picked region preset,
     * then show/hide them accordingly. Not stored anywhere itself
     * (#cfg_native_region has no name attribute) — it only ever writes into
     * the three fields that already are.
     */
    window.pluginBitwardensendApplyNativeRegion = function () {
        const select = document.getElementById('cfg_native_region');
        const preset = select && NATIVE_REGION_PRESETS[select.value];
        if (preset) {
            const identity = document.getElementById('cfg_native_identity_url');
            const api = document.getElementById('cfg_native_api_url');
            const webVault = document.getElementById('cfg_native_web_vault_url');
            if (identity) {
                identity.value = preset.identity;
            }
            if (api) {
                api.value = preset.api;
            }
            if (webVault) {
                webVault.value = preset.webVault;
            }
        }

        window.pluginBitwardensendToggleNativeRegion();
    };

    /**
     * Preselect #cfg_native_region on load by matching the three stored URLs
     * against the known presets ("custom"/self-hosted when none match), then
     * show/hide them to match.
     */
    window.pluginBitwardensendSyncNativeRegion = function () {
        const select = document.getElementById('cfg_native_region');
        const identity = document.getElementById('cfg_native_identity_url');
        const api = document.getElementById('cfg_native_api_url');
        const webVault = document.getElementById('cfg_native_web_vault_url');
        if (!select || !identity || !api || !webVault) {
            return;
        }

        const match = Object.keys(NATIVE_REGION_PRESETS).find((key) => {
            const preset = NATIVE_REGION_PRESETS[key];
            return preset.identity === identity.value
                && preset.api === api.value
                && preset.webVault === webVault.value;
        });
        select.value = match || 'custom';

        window.pluginBitwardensendToggleNativeRegion();
    };

    /**
     * Keep the "required" property in sync with actual visibility.
     *
     * A field can carry the HTML required attribute while sitting inside a
     * data-bws-driver row that is currently display:none — the
     * browser still counts it during constraint validation (display:none does
     * NOT exempt a field from that, only e.g. type="hidden" or disabled do),
     * but can't focus it to report the error, so it just logs "An invalid
     * form control is not focusable" to the console and silently refuses to
     * submit. Fields opt in with data-bws-required="1" (or "0" for a secret
     * that is only required until a value is already stored server-side);
     * this runs after every visibility change so only the fields actually
     * showing on screen can ever carry "required".
     */
    window.pluginBitwardensendUpdateRequiredFields = function () {
        const fields = document.querySelectorAll('[data-bws-required]');

        Array.prototype.forEach.call(fields, (field) => {
            const wanted = field.getAttribute('data-bws-required') === '1';
            field.required = wanted && field.offsetParent !== null;
        });
    };

    /**
     * Enables Select2 on the "recipient emails" multi-select (email-
     * verified-recipients mode): the item's own requesters/observers/
     * assignees as selectable options, rendered server-side as real
     * <option> elements (see _send_form_fields.html.twig — nothing built
     * from JSON here, deliberately: that would mean escaping GLPI user
     * names/addresses for safe inline-<script> embedding by hand instead
     * of letting Twig's own auto-escaping handle it). tags:true also lets
     * a technician type any other address, same as the plain text field
     * this replaced.
     *
     * jQuery and Select2 are assumed already loaded globally — GLPI core
     * pulls them in on every page that renders one of its own Dropdowns,
     * which this form's surrounding page already does elsewhere.
     *
     * Safe to call more than once (the dialog can be reopened): destroys
     * an existing instance first rather than erroring on a double-init.
     *
     * scope is the .plugin-bitwardensend-form this call applies to - not
     * looked up document-wide, since the same form markup (and so the same
     * data-bws-role markers) can exist more than once on the page at a time
     * (see _send_form_fields.html.twig's own docblock).
     */
    window.pluginBitwardensendInitEmailsSelect = function (scope) {
        const field = scope ? scope.querySelector('[data-bws-role="emails"]') : null;
        if (!field || typeof window.jQuery !== 'function' || !window.jQuery.fn.select2) {
            return;
        }

        const $field = window.jQuery(field);
        if ($field.data('select2')) {
            $field.select2('destroy');
        }

        $field.select2({
            tags: true,
            tokenSeparators: [',', ' '],
            width: '100%',
            placeholder: field.dataset.bwsPlaceholder || '',
        });
    };

    /**
     * Copy a link to the clipboard.
     */
    window.pluginBitwardensendCopy = function (button, value) {
        const done = function () {
            const icon = button.querySelector('i');
            if (!icon) {
                return;
            }
            const previous = icon.className;
            icon.className = 'ti ti-check text-green';
            window.setTimeout(() => { icon.className = previous; }, 1500);
        };

        if (navigator.clipboard && window.isSecureContext) {
            navigator.clipboard.writeText(value).then(done);
            return;
        }

        const field = document.createElement('textarea');
        field.value = value;
        field.style.position = 'fixed';
        field.style.opacity = '0';
        document.body.appendChild(field);
        field.select();
        document.execCommand('copy');
        field.remove();
        done();
    };

    /**
     * A random string drawn from charset, length characters long. Uses
     * crypto.getRandomValues rather than Math.random — these fill fields
     * meant to be secrets.
     */
    function pluginBitwardensendRandomString(charset, length) {
        const randomValues = new Uint32Array(length);
        window.crypto.getRandomValues(randomValues);

        let value = '';
        for (let i = 0; i < length; i++) {
            value += charset[randomValues[i] % charset.length];
        }
        return value;
    }

    /**
     * Fill the Link password field with a random password.
     *
     * Fixed charset and length, unlike the "Content to share" generator
     * below: this password only ever needs to be read once, over the phone
     * or a text message per the field's own hint, so it excludes visually
     * ambiguous characters (0/O, 1/l/I) instead of offering the same
     * character-class options.
     *
     * button is the clicked element: the target field is looked up within
     * its own .plugin-bitwardensend-form, not document-wide - the same form
     * markup can exist more than once on the page at a time (see
     * _send_form_fields.html.twig's own docblock).
     */
    window.pluginBitwardensendGeneratePassword = function (button) {
        const scope = button && button.closest('.plugin-bitwardensend-form');
        const field = scope ? scope.querySelector('[data-bws-role="password"]') : null;
        if (!field) {
            return;
        }

        const charset = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%^&*-_=+';
        field.value = pluginBitwardensendRandomString(charset, 20);
        field.dispatchEvent(new Event('input', { bubbles: true }));
    };

    /**
     * Fill the "Content to share" field with a random string built from the
     * generator panel's own length and character-class checkboxes — unlike
     * the Link password generator, this content can be anything from an API
     * key to a service password with its own character rules, so the
     * technician picks what to include rather than a fixed recipe.
     *
     * button is the clicked element: every field below is looked up within
     * its own .plugin-bitwardensend-form, not document-wide - the same form
     * markup can exist more than once on the page at a time (see
     * _send_form_fields.html.twig's own docblock).
     */
    window.pluginBitwardensendGenerateSecret = function (button) {
        const scope = button && button.closest('.plugin-bitwardensend-form');
        const field = scope ? scope.querySelector('[data-bws-role="secret"]') : null;
        if (!field) {
            return;
        }

        const lengthInput = scope.querySelector('[data-bws-role="secret-length"]');
        let length = parseInt(lengthInput && lengthInput.value, 10) || 20;
        length = Math.min(128, Math.max(4, length));

        const classes = [
            { role: 'secret-upper', chars: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' },
            { role: 'secret-lower', chars: 'abcdefghijklmnopqrstuvwxyz' },
            { role: 'secret-numbers', chars: '0123456789' },
            { role: 'secret-symbols', chars: '!@#$%^&*()-_=+[]{}<>?' }
        ];

        let charset = classes.reduce((chars, charClass) => {
            const checkbox = scope.querySelector(`[data-bws-role="${charClass.role}"]`);
            return (checkbox && checkbox.checked) ? chars + charClass.chars : chars;
        }, '');

        // Every class unchecked would otherwise generate nothing at all —
        // letters and digits is a friendlier fallback than refusing to act.
        if (!charset) {
            charset = classes[0].chars + classes[1].chars + classes[2].chars;
        }

        field.value = pluginBitwardensendRandomString(charset, length);
        field.dispatchEvent(new Event('input', { bubbles: true }));
    };

    /**
     * Strips scripting-capable markup before it is ever assigned to
     * innerHTML. The <textarea> fallback path is already escaped text by
     * the time it reaches here, but the TinyMCE path assigns
     * editor.getContent() as close to verbatim — its own sanitizer runs
     * on setContent(), not necessarily on whatever getContent() returns
     * back, and that content can come from a GLPI followup template
     * authored by anyone holding itilfollowuptemplate UPDATE, not just an
     * admin.
     *
     * Parsed into a detached document via DOMParser rather than
     * regexing scripting out of a string, so this follows the same rules
     * a browser's own HTML parser does; walks every element removing
     * disallowed tags/attributes, then re-serializes.
     */
    function pluginBitwardensendSanitizeRichText(html) {
        const doc = new DOMParser().parseFromString(html, 'text/html');

        const disallowed = ['script', 'iframe', 'object', 'embed', 'style', 'link', 'meta', 'base', 'form'];
        Array.prototype.forEach.call(doc.querySelectorAll(disallowed.join(',')), (node) => {
            node.remove();
        });

        // Matched by local name (after any "prefix:"), not just the bare
        // name: SVG's <a> uses xlink:href, whose attr.name is the literal
        // string "xlink:href" - it would otherwise match neither 'href' nor
        // 'src' and sail through untouched.
        const navigatingAttributes = ['href', 'src', 'action', 'formaction', 'poster', 'data'];

        const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT);
        let node = walker.currentNode;
        while (node) {
            // Array.from(), not the live NamedNodeMap directly: removing an
            // attribute while iterating it in place would skip the next one.
            Array.prototype.slice.call(node.attributes || []).forEach((attr) => {
                const name = attr.name.toLowerCase();
                if (name.indexOf('on') === 0) {
                    node.removeAttribute(attr.name);
                    return;
                }
                const localName = name.replace(/^[^:]+:/, '');
                // Browsers strip every ASCII tab/newline/CR from anywhere
                // in a URL, plus any leading C0 control character or
                // space, before parsing it for navigation (WHATWG URL
                // Standard's own basic URL parser) - do the same before
                // testing the scheme. Covers both a hidden tab inside the
                // word (e.g. "jav" + tab + "ascript:") and a leading
                // control character before the word - both slip past a
                // narrower check untouched here but still resolve to a
                // working javascript: URI on click.
                // no-control-regex disabled below: intentional, this range
                // is exactly the set of bytes a browser itself strips from
                // a URL before parsing it, per the comment above.
                // eslint-disable-next-line no-control-regex
                const normalizedValue = attr.value.replace(/[\x00-\x20]/g, '');
                if (navigatingAttributes.indexOf(localName) !== -1
                    && /^(javascript|data|vbscript):/i.test(normalizedValue)) {
                    node.removeAttribute(attr.name);
                }
            });
            node = walker.nextNode();
        }

        return doc.body.innerHTML;
    }

    /**
     * Refresh the followup preview, substituting {expiration}/{max_access}
     * with the current form values. {url} stays a placeholder — the real
     * link doesn't exist until the Send is created.
     *
     * Translated strings come through data-bws-* attributes on the
     * followup-block element, not hardcoded (no __() in plain JS).
     *
     * Handles both a TinyMCE editor (used as-is, already HTML) and a plain
     * <textarea> fallback (escaped first, since it's user-typed text).
     *
     * scope is the .plugin-bitwardensend-form this call applies to - not
     * looked up document-wide, since the same form markup (and so the same
     * data-bws-role markers) can exist more than once on the page at a time
     * (see _send_form_fields.html.twig's own docblock).
     */
    window.pluginBitwardensendUpdateFollowupPreview = function (scope) {
        if (!scope) {
            return;
        }

        const block = scope.querySelector('[data-bws-role="followup-block"]');
        const preview = scope.querySelector('[data-bws-role="followup-preview"]');
        const daysSelect = scope.querySelector('[data-bws-role="days"]');
        const maxAccessInput = scope.querySelector('[data-bws-role="max-access"]');
        const textarea = scope.querySelector('[data-bws-role="followup"]');
        if (!block || !preview || !daysSelect || !maxAccessInput || !textarea) {
            return;
        }

        const editor = (window.tinymce && window.tinymce.get) ? window.tinymce.get(textarea.id) : null;

        const escapeHtml = function (value) {
            const div = document.createElement('div');
            div.textContent = value;
            return div.innerHTML;
        };

        const days = parseInt(daysSelect.value, 10) || 0;
        const maxAccess = parseInt(maxAccessInput.value, 10) || 0;
        const expiration = new Date(Date.now() + days * 86400000).toLocaleString();
        const maxAccessText = maxAccess > 0 ? String(maxAccess) : block.dataset.bwsUnlimited;
        // {url} in the actual followup becomes a whole clickable link, so its
        // preview gets an <em> wrapper too — but {url_raw} exists specifically
        // to be dropped inside a raw href="..." (a custom link, e.g. from a
        // GLPI followup template with its own wording), where any tag would
        // break the markup exactly like {url} would. Its preview stays plain
        // escaped text for the same reason.
        const urlPlaceholderText = escapeHtml(block.dataset.bwsLinkPlaceholder);
        const urlHtml = `<em class="text-secondary">${urlPlaceholderText}</em>`;

        let html = editor ? editor.getContent() : escapeHtml(textarea.value).replace(/\n/g, '<br>');
        // Must come before the bare '{url_raw}' split below, for the same reason
        // as in Send::addFollowup() server-side: it would otherwise consume the
        // token this one still needs to match.
        html = html.split('https://bitwardensend.invalid/{url_raw}').join(urlPlaceholderText);
        html = html.split('{url}').join(urlHtml);
        html = html.split('{url_raw}').join(urlPlaceholderText);
        html = html.split('{expiration}').join(escapeHtml(expiration));
        html = html.split('{max_access}').join(escapeHtml(maxAccessText));

        preview.innerHTML = pluginBitwardensendSanitizeRichText(html);

        // Lazily capture the "nothing edited yet" baseline for the followup
        // template selector's overwrite confirmation, the first time the rich
        // text editor is actually up (see pluginBitwardensendApplyFollowupTemplate
        // for why this only ever happens through the editor, never the plain
        // textarea fallback).
        const templateSelect = scope.querySelector('[data-bws-role="followup-template"]');
        if (templateSelect) {
            // The <select> itself is capped to a narrow width (see .bws-side-control
            // in css/bitwardensend.css) so a long GLPI template name gets clipped
            // with no way to read it — mirroring the selected option's own text
            // onto the element's title gives that back as a native hover tooltip.
            const selectedOption = templateSelect.options[templateSelect.selectedIndex];
            templateSelect.title = selectedOption ? selectedOption.textContent.trim() : '';

            if (templateSelect._bwsBaseline === undefined && editor) {
                templateSelect._bwsBaseline = editor.getContent();
            }
        }
    };

    /**
     * Current followup content as TinyMCE sees it, or null before it's
     * initialized. Not the raw <textarea> value: TinyMCE reformats markup on
     * load, so comparing a pre-init baseline to a post-init textarea value
     * would falsely look like an edit. Always read through this same
     * accessor for both sides of that comparison.
     */
    function pluginBitwardensendGetFollowupEditorContent(scope) {
        const textarea = scope ? scope.querySelector('[data-bws-role="followup"]') : null;
        const editor = (textarea && window.tinymce && window.tinymce.get) ? window.tinymce.get(textarea.id) : null;
        return editor ? editor.getContent() : null;
    }

    /**
     * Puts content into the followup field (editor or plain <textarea>
     * fallback) and refreshes the {url}/{expiration}/{max_access} preview -
     * the part shared between the plugin-default and GLPI-template branches
     * of pluginBitwardensendApplyFollowupTemplate below.
     */
    function pluginBitwardensendSetFollowupContent(scope, select, content) {
        const textarea = scope ? scope.querySelector('[data-bws-role="followup"]') : null;
        const editor = (textarea && window.tinymce && window.tinymce.get) ? window.tinymce.get(textarea.id) : null;

        if (editor) {
            editor.setContent(content);
            select._bwsBaseline = editor.getContent();
        } else if (textarea) {
            textarea.value = content;
        }

        window.pluginBitwardensendUpdateFollowupPreview(scope);
    }

    /**
     * Load the selected followup template — this plugin's own default, or one
     * of GLPI's followup templates ("gabarits de suivi") — into the followup
     * editor, replacing its current content.
     *
     * Asks for confirmation first if the field holds edits made since the last
     * template was applied (or since the dialog opened). Silently replaces
     * otherwise — including when running on the plain <textarea> fallback,
     * where that check cannot be done reliably (see
     * pluginBitwardensendGetFollowupEditorContent): no worse than before this
     * selector existed.
     *
     * The plugin's own default template's content is already known
     * client-side (it is just this configuration's own template string), so
     * that option's content comes straight from its data-bws-content
     * attribute. A GLPI followup template is fetched and rendered on demand
     * instead (ajax/followup_template.php) — its content is never sent to
     * the browser until actually picked, unlike the plugin default. See
     * Send::getFollowupTemplatesForItem()'s docblock for why.
     *
     * The {url}/{expiration}/{max_access} substitution happens server-side at
     * submission time, on whatever text ends up in the field: a GLPI template
     * using those same placeholders works exactly like the plugin's own
     * default, no special-casing needed here.
     */
    window.pluginBitwardensendApplyFollowupTemplate = function (select) {
        const scope = select.closest('.plugin-bitwardensend-form');
        const editorContent = pluginBitwardensendGetFollowupEditorContent(scope);

        if (editorContent !== null && select._bwsBaseline !== undefined && editorContent !== select._bwsBaseline) {
            const confirmMessage = select.dataset.bwsConfirmReplace || 'Replace the current text?';
            if (!window.confirm(confirmMessage)) {
                // Revert the dropdown: the field itself was never touched.
                select.value = select._bwsLastValue || '';
                return;
            }
        }

        const templateId = select.value;
        select._bwsLastValue = templateId;

        if (templateId === '') {
            const option = select.options[select.selectedIndex];
            const content = option ? (option.getAttribute('data-bws-content') || '') : '';
            pluginBitwardensendSetFollowupContent(scope, select, content);
            return;
        }

        const itemtype = select.dataset.bwsItemtype || '';
        const items_id = select.dataset.bwsItemsId || '';
        const url = `${CFG_GLPI.root_doc}/plugins/bitwardensend/ajax/followup_template.php`
            + `?itemtype=${encodeURIComponent(itemtype)}`
            + `&items_id=${encodeURIComponent(items_id)}`
            + `&template_id=${encodeURIComponent(templateId)}`;

        select.disabled = true;

        fetch(url, { credentials: 'same-origin' })
            .then((response) => response.json().then((body) => ({ ok: response.ok, body: body })))
            .then((result) => {
                select.disabled = false;

                // select.value may have already moved on to a different
                // option (or back to the plugin default) while this request
                // was in flight - applying a now-stale response would
                // silently overwrite whatever the technician picked instead.
                if (select.value !== templateId) {
                    return;
                }

                if (!result.ok || typeof result.body.content !== 'string') {
                    throw new Error('bitwardensend: followup template fetch failed');
                }

                pluginBitwardensendSetFollowupContent(scope, select, result.body.content);
            })
            .catch(() => {
                select.disabled = false;
                // Left selected rather than snapped back to the plugin
                // default: the editor was never touched by this failed
                // attempt either, so reverting just the dropdown would make
                // the two disagree about what is actually loaded.
                window.alert(select.dataset.bwsLoadError || 'Could not load that template.');
            });
    };

    /**
     * TinyMCE renders its editable area in an <iframe>: keystrokes inside it
     * never bubble up to this document, so the delegated 'input' listener
     * below cannot see them. Polling is simpler and more robust than hooking
     * TinyMCE's own event API from here, given the editor initializes
     * asynchronously (via a <script> GLPI injects when the field first
     * renders) and this file has no reliable signal for exactly when that
     * finishes.
     *
     * Exported on window (unlike the other internal-only helpers below):
     * form.html.twig's own trailing <script> calls it for the tab's modal,
     * and the timeline's inline answer_form.html.twig calls it directly
     * from its own inline <script> — each passing its own <form> as scope,
     * so only the instance that actually just loaded keeps polling (see
     * pluginBitwardensendUpdateFollowupPreview's own docblock for why scope
     * matters here at all).
     */
    let followupPreviewInterval = null;

    window.pluginBitwardensendStartFollowupPreviewPolling = function (scope) {
        if (followupPreviewInterval !== null) {
            window.clearInterval(followupPreviewInterval);
        }
        followupPreviewInterval = window.setInterval(() => {
            window.pluginBitwardensendUpdateFollowupPreview(scope);
        }, 800);
    };

    /**
     * Hide the followup text area when posting a followup is turned off, react to
     * the Send driver selector, and load a followup template when one is picked.
     * Delegated, so it works on markup injected later by a tab load.
     */
    document.addEventListener('change', (event) => {
        if (!event.target) {
            return;
        }

        if (event.target.id === 'cfg_send_driver') {
            window.pluginBitwardensendToggleSendDriver();
            return;
        }

        if (event.target.id === 'cfg_native_region') {
            window.pluginBitwardensendApplyNativeRegion();
            return;
        }

        if (event.target.matches('[data-bws-role="add-followup"]')) {
            const scope = event.target.closest('.plugin-bitwardensend-form');
            const block = scope ? scope.querySelector('[data-bws-role="followup-block"]') : null;
            // The private-followup row is a child of this block now (the
            // compact icon+switch next to the followup text, not a separate
            // row above it), so hiding the block already hides it — no need to
            // toggle it separately here anymore.
            if (block) {
                // A class toggle, not style.display: this block also carries
                // Bootstrap/Tabler's "d-flex" utility class, which is itself
                // !important and would otherwise keep overriding a plain inline
                // display style regardless of what this sets it to. See
                // css/bitwardensend.css for the matching #id.bws-d-none rule.
                block.classList.toggle('bws-d-none', !event.target.checked);
            }
            return;
        }

        if (event.target.matches('[data-bws-role="followup-template"]')) {
            window.pluginBitwardensendApplyFollowupTemplate(event.target);
            return;
        }

        if (event.target.matches('[data-bws-role="followup"], [data-bws-role="days"], [data-bws-role="max-access"]')) {
            window.pluginBitwardensendUpdateFollowupPreview(event.target.closest('.plugin-bitwardensend-form'));
        }
    });

    // 'change' alone only fires on blur for text inputs/textareas: 'input' keeps
    // the preview in sync while typing.
    document.addEventListener('input', (event) => {
        if (event.target && event.target.matches
            && event.target.matches('[data-bws-role="followup"], [data-bws-role="days"], [data-bws-role="max-access"]')) {
            window.pluginBitwardensendUpdateFollowupPreview(event.target.closest('.plugin-bitwardensend-form'));
        }
    });

    /**
     * Guard against a double submit: creating a Send calls out to the
     * Bitwarden API, which can be slow enough for an impatient second click to
     * land before the page has navigated away, creating a second Send.
     * Delegated, so it covers both places this form is shown (the tab's own
     * modal and the timeline's inline answer form).
     */
    document.addEventListener('submit', (event) => {
        const form = event.target;
        if (!form.classList || !form.classList.contains('plugin-bitwardensend-form')) {
            return;
        }

        const button = form.querySelector('button[name="create_send"]');
        if (!button || button.disabled) {
            return;
        }

        // Deferred rather than disabled right away: some browsers exclude a
        // disabled control's name/value pair from a submission already in
        // flight if it is disabled synchronously within its own submit
        // handler, which would drop create_send from the POST data.
        window.setTimeout(() => {
            button.disabled = true;
            const icon = button.querySelector('i');
            if (icon) {
                icon.outerHTML = '<span class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span>';
            }
        }, 0);
    });

    // Delegated so a click on the icon inside a button (not the button
    // itself) still counts — closest() reaches the button either way.
    document.addEventListener('click', (event) => {
        const passwordButton = event.target.closest && event.target.closest('[data-bws-role="generate-password"]');
        if (passwordButton) {
            window.pluginBitwardensendGeneratePassword(passwordButton);
        }
        const secretButton = event.target.closest && event.target.closest('[data-bws-role="generate-secret"]');
        if (secretButton) {
            window.pluginBitwardensendGenerateSecret(secretButton);
        }

        // "Bitwarden Sends" tab (list.html.twig): CSP blocks inline
        // onclick="..." attributes, so these three actions are read back
        // from data-bws-* attributes instead.
        const dialogButton = event.target.closest && event.target.closest('[data-bws-action="open-dialog"]');
        if (dialogButton) {
            window.pluginBitwardensendDialog(dialogButton.dataset.bwsItemtype, dialogButton.dataset.bwsItemsId);
        }
        const copyButton = event.target.closest && event.target.closest('[data-bws-action="copy"]');
        if (copyButton) {
            window.pluginBitwardensendCopy(copyButton, copyButton.dataset.bwsCopyValue);
        }
        const confirmButton = event.target.closest && event.target.closest('[data-bws-action="confirm"]');
        if (confirmButton) {
            window.pluginBitwardensendConfirm(confirmButton);
        }
    });

    /**
     * Runs init(element) once for every element matching selector already in
     * the page, then again for every later match — however it was inserted
     * (full page load, a GLPI tab's AJAX reload, glpi_ajax_dialog's jQuery
     * insertion, or this plugin's own innerHTML fallback in
     * pluginBitwardensendDialog). Marks each element so it is only
     * initialized once, even if it briefly leaves and re-enters the DOM.
     *
     * Replaces the old per-template inline <script> tags: GLPI's
     * Content-Security-Policy support (see setup.php's csp_compliant) blocks
     * inline scripts without a per-request nonce, and Twig resolves a
     * csp_nonce() call at template-compile time, which used to hard-crash
     * every page this plugin renders on a GLPI version that doesn't register
     * that function yet. Watching for stable markers instead needs no nonce
     * at all, following the same pattern other GLPI plugins use (e.g.
     * https://github.com/pluginsGLPI/credit/commit/ae7c45792f928cd7aca73fbb5ed5d336cc2e8123).
     */
    function pluginBitwardensendWatch(selector, init) {
        const tryInit = (el) => {
            if (el.dataset.bwsReady) {
                return;
            }
            el.dataset.bwsReady = '1';
            init(el);
        };

        Array.prototype.forEach.call(document.querySelectorAll(selector), tryInit);

        new MutationObserver((mutations) => {
            mutations.forEach((mutation) => {
                Array.prototype.forEach.call(mutation.addedNodes, (node) => {
                    if (node.nodeType !== 1) {
                        return;
                    }
                    if (node.matches && node.matches(selector)) {
                        tryInit(node);
                    }
                    if (node.querySelectorAll) {
                        Array.prototype.forEach.call(node.querySelectorAll(selector), tryInit);
                    }
                });
            });
        }).observe(document.body, { childList: true, subtree: true });
    }

    /**
     * GLPI opens the timeline's answer form via Bootstrap collapse on the
     * surrounding "new-PluginBitwardensendSend-block" element (see
     * Send::getTimelineAnswerActions — that id comes from the 'class' this
     * plugin registers there). Without this, the browser tends to land the
     * viewport on whatever part of the newly-expanded, fairly tall form ends
     * up under the click point — usually its bottom half, not its start.
     *
     * A single scroll attempt, however it was timed, still landed low in the
     * form (confirmed: the "show" class does flip correctly on open) — the
     * likely culprit is the followup field's TinyMCE editor initializing
     * asynchronously further down the form and nudging the scroll position
     * once its iframe swaps in, after any one-shot attempt already ran.
     * Re-asserting the scroll for a few seconds wins that race regardless of
     * exactly when TinyMCE (or anything else) settles, instead of guessing.
     */
    function pluginBitwardensendWatchAnswerBlockScroll(answerBlock) {
        const reassertScrollToStart = function () {
            // First attempt right away — setInterval's own first tick only
            // fires after its delay, which would otherwise leave the scroll
            // doing nothing for the first 400ms after the click.
            answerBlock.scrollIntoView({ block: 'start', behavior: 'smooth' });
            let attempts = 1;
            const interval = window.setInterval(function () {
                answerBlock.scrollIntoView({ block: 'start', behavior: 'smooth' });
                attempts++;
                if (attempts >= 6) {
                    window.clearInterval(interval);
                }
            }, 400);
        };

        // Primary path, if this collapse is in fact driven through
        // Bootstrap's own JS component.
        answerBlock.addEventListener('shown.bs.collapse', reassertScrollToStart);

        // Fallback: watch the "show" class itself rather than trust that
        // event firing, for whatever actually toggles this collapse open.
        let wasShown = answerBlock.classList.contains('show');
        new MutationObserver(function () {
            const isShown = answerBlock.classList.contains('show');
            if (isShown && !wasShown) {
                reassertScrollToStart();
            }
            wasShown = isShown;
        }).observe(answerBlock, { attributes: true, attributeFilter: ['class'] });
    }

    // Covers both renders of the shared form partial (the "Bitwarden Sends"
    // tab's own modal, and the ticket timeline's inline answer form) — every
    // bws_* id is unique per render, see _send_form_fields.html.twig.
    pluginBitwardensendWatch('.plugin-bitwardensend-form', (form) => {
        window.pluginBitwardensendUpdateFollowupPreview(form);
        window.pluginBitwardensendStartFollowupPreviewPolling(form);
        window.pluginBitwardensendInitEmailsSelect(form);

        const answerBlock = form.closest('#new-PluginBitwardensendSend-block');
        if (answerBlock) {
            pluginBitwardensendWatchAnswerBlockScroll(answerBlock);
        }
    });

    // Config tab: applies the initial show/hide state, whether the tab was
    // loaded with the page or injected by AJAX.
    pluginBitwardensendWatch('#cfg_send_driver', () => {
        window.pluginBitwardensendToggleSendDriver();
        window.pluginBitwardensendSyncNativeRegion();
    });
})();
