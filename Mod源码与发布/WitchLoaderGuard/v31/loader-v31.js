/*mod_start*//*this is the mod framework for gc game developer*/
;(function () {
    window.document.title += 'mod版本';
    try {
        var __wl_fs = require('fs');
        if (!__wl_fs.existsSync('./mod.txt')) { __wl_fs.writeFileSync('./mod.txt', ''); }

        // ---- mod.txt parsing (BOM / CRLF / blank lines / whitespace tolerant) ----
        var __wl_text = __wl_fs.readFileSync('./mod.txt').toString();
        if (__wl_text.charCodeAt(0) === 0xFEFF) __wl_text = __wl_text.slice(1);
        __wl_text = __wl_text.replace(/\uFEFF/g, '');
        var __wl_lines = __wl_text.split(/\r?\n|\r/);
        var __wl_modList = [];
        for (var __wl_li = 0; __wl_li < __wl_lines.length; __wl_li++) {
            var __wl_line = __wl_lines[__wl_li].trim();
            if (!__wl_line) continue;
            var __wl_entry = __wl_line.split(/[|/:]/);
            __wl_entry[0] = String(__wl_entry[0] || '').trim();
            if (__wl_entry.length > 1) __wl_entry[1] = String(__wl_entry[1] || '').trim();
            if (!__wl_entry[0]) continue;
            __wl_modList.push(__wl_entry);
        }

        var __wl_codeLS = {};
        var __wl_workshopPath = '../../workshop/content/' + 3265880;
        var __wl_appendBuf = null;
        function __wl_appendOn(__wl_name) {
            if (__wl_appendBuf === null) {
                __wl_appendBuf = __wl_fs.readFileSync('./mod.txt').toString();
                if (__wl_appendBuf.charCodeAt(0) === 0xFEFF) __wl_appendBuf = __wl_appendBuf.slice(1);
            }
            var __wl_prefix = (__wl_appendBuf.length > 0 && !/\r?\n$/.test(__wl_appendBuf)) ? '\n' : '';
            var __wl_added = __wl_name + ':on\n';
            __wl_fs.appendFileSync('./mod.txt', __wl_prefix + __wl_added);
            __wl_appendBuf += __wl_prefix + __wl_added;
        }
        if (__wl_fs.existsSync(__wl_workshopPath)) {
            var __wl_dirs = __wl_fs.readdirSync(__wl_workshopPath);
            for (var __wl_di = 0; __wl_di < __wl_dirs.length; __wl_di++) {
                if (!__wl_fs.lstatSync(__wl_workshopPath + '/' + __wl_dirs[__wl_di]).isDirectory()) continue;
                var __wl_two = __wl_fs.readdirSync(__wl_workshopPath + '/' + __wl_dirs[__wl_di]);
                for (var __wl_tj = 0; __wl_tj < __wl_two.length; __wl_tj++) {
                    if (!__wl_two[__wl_tj].startsWith('ScriptNameFlag_')) continue;
                    var __wl_name = __wl_two[__wl_tj].slice(15).split('.')[0];
                    if (!__wl_fs.existsSync(__wl_workshopPath + '/' + __wl_dirs[__wl_di] + '/script.js')) continue;
                    __wl_codeLS[__wl_name] = __wl_workshopPath + '/' + __wl_dirs[__wl_di] + '/script.js';
                    if (__wl_modList.findIndex(function (__wl_item) { return __wl_item[0] == __wl_name; }) == -1) {
                        __wl_appendOn(__wl_name);
                        __wl_modList.push([__wl_name, 'on']);
                    }
                }
            }
        }

        // Compatibility aliases: a few mods (CardInherit, StartingLoadout, ...) read loader
        // variables by their legacy names at eval time. The loader itself only uses __wl_*,
        // so even if a mod overwrites an alias the loader is unaffected; aliases are restored
        // before every mod eval.
        var fs, modList, codeLS;
        for (var __wl_i = 0; __wl_i < __wl_modList.length; __wl_i++) {
            var __wl_one = __wl_modList[__wl_i];
            if (!__wl_one || __wl_one[1] != 'on') continue;
            var __wl_modName = __wl_one[0];
            fs = __wl_fs; modList = __wl_modList; codeLS = __wl_codeLS;
            try {
                var __wl_script = __wl_fs.readFileSync(__wl_codeLS[__wl_modName] ? __wl_codeLS[__wl_modName] : './mod/' + __wl_modName + '/script.js').toString();
                eval(__wl_script);
            } catch (e) {
                alert('error:mod:' + __wl_modName + ':' + e.toString());
            }
        }
    } catch (e) { alert('error:' + e.toString()); }
})();
/*mod_end*/