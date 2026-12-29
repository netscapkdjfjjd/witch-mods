/*mod_start*//*this is the mod framework for gc game developer*/
;(function () {
    var __dbgFile = 'D:/360/魔女黏糊笔记Mod工作区/Mod源码与发布/WitchLoaderGuard/v4/v4-run.log';
    function __dbg(m) { try { require('fs').appendFileSync(__dbgFile, m + '\n'); } catch (e) {} }
    __dbg('=== loader v4 start ' + new Date().toISOString() + ' ===');
    window.document.title += 'mod版本';
    try {
        var fs = require('fs');
        if (!fs.existsSync('./mod.txt')) {
            fs.writeFileSync('./mod.txt', '');
        }
        var modList = fs.readFileSync('./mod.txt').toString();
        if (modList.includes('\r')) {
            modList = modList.replaceAll('\r', '');
        }
        modList = modList.split(/\n/);
        for (var p = 0; p < modList.length; p++) {
            if (modList[p].includes('|')) modList[p] = modList[p].split('|');
            else if (modList[p].includes('/')) modList[p] = modList[p].split('/');
            else if (modList[p].includes(':')) modList[p] = modList[p].split(':');
            if (modList[p].length == 1 && modList[p][0] == '') modList.splice(p, 1);
        }
        var codeLS = {};
        var workshopPath = '../../workshop/content/' + 3265880;
        if (fs.existsSync(workshopPath)) {
            var directories = fs.readdirSync(workshopPath);
            for (var di = 0; di < directories.length; di++) {
                if (!fs.lstatSync(workshopPath + '/' + directories[di]).isDirectory()) continue;
                var two = fs.readdirSync(workshopPath + '/' + directories[di]);
                for (var tj = 0; tj < two.length; tj++) {
                    if (two[tj].startsWith('ScriptNameFlag_')) {
                        var codeName = two[tj].slice(15);
                        codeName = codeName.split('.')[0];
                        if (fs.existsSync(workshopPath + '/' + directories[di] + '/script.js')) {
                            codeLS[codeName] = workshopPath + '/' + directories[di] + '/script.js';
                            if (modList.findIndex(function (item) { return item[0] == codeName; }) == -1) {
                                if (!fs.readFileSync('./mod.txt').toString().endsWith('\n')) {
                                    fs.appendFileSync('./mod.txt', '\n');
                                }
                                fs.appendFileSync('./mod.txt', codeName + ':on');
                                modList.push([codeName, 'on']);
                            }
                        }
                    }
                }
            }
        }
        __dbg('modList=' + JSON.stringify(modList.map(function (x) { return x && x[0]; })) + ' codeLS=' + JSON.stringify(Object.keys(codeLS)));
        var vm = null;
        try { vm = require('vm'); } catch (e) { vm = null; }
        __dbg('vm=' + (vm ? 'yes' : 'no'));
        var root = window;
        var shared = {};
        var internalNames = { window: true, self: true, global: true, globalThis: true, require: true, process: true, Buffer: true, codeLS: true, modList: true, __modName: true, __modPath: true };

        function isOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

        function runIsolated(modName, modPath, source) {
            var sb = {};
            var base = {};
            var names = Object.getOwnPropertyNames(root);
            for (var ni = 0; ni < names.length; ni++) {
                var nk = names[ni];
                if (nk === 'window' || nk === 'self' || nk === 'global' || nk === 'globalThis') continue;
                try { sb[nk] = root[nk]; base[nk] = sb[nk]; } catch (e) {}
            }
            sb.window = root;
            sb.self = root;
            try { sb.require = require; } catch (e) {}
            try { if (typeof process !== 'undefined') sb.process = process; } catch (e) {}
            try { if (typeof Buffer !== 'undefined') sb.Buffer = Buffer; } catch (e) {}
            if (!('console' in sb) && typeof console !== 'undefined') sb.console = console;
            if (!('setTimeout' in sb) && typeof setTimeout !== 'undefined') sb.setTimeout = setTimeout;
            if (!('clearTimeout' in sb) && typeof clearTimeout !== 'undefined') sb.clearTimeout = clearTimeout;
            if (!('setInterval' in sb) && typeof setInterval !== 'undefined') sb.setInterval = setInterval;
            if (!('clearInterval' in sb) && typeof clearInterval !== 'undefined') sb.clearInterval = clearInterval;
            sb.codeLS = codeLS;
            sb.modList = modList;
            sb.__modName = modName;
            sb.__modPath = modPath;
            base.codeLS = codeLS; base.modList = modList; base.__modName = modName; base.__modPath = modPath;
            var sharedBase = {};
            for (var sk in shared) {
                if (isOwn(shared, sk)) {
                    sb[sk] = shared[sk];
                    base[sk] = sb[sk];
                    sharedBase[sk] = true;
                }
            }
            __dbg('iso-copy-done ' + modName + ' keys=' + Object.keys(sb).length);
            vm.createContext(sb);
            __dbg('iso-context-created ' + modName);
            vm.runInContext(source, sb, { filename: modPath });
            __dbg('iso-ran ' + modName);
            var post = Object.getOwnPropertyNames(sb);
            for (var pi = 0; pi < post.length; pi++) {
                var pk = post[pi];
                if (internalNames[pk]) continue;
                var val;
                try { val = sb[pk]; } catch (e) { continue; }
                if (!isOwn(base, pk)) {
                    shared[pk] = val;
                } else if (!Object.is(val, base[pk])) {
                    if (sharedBase[pk]) shared[pk] = val;
                    else { try { root[pk] = val; } catch (e) {} }
                }
            }
        }

        for (var idx = 0; idx < modList.length; idx++) {
            if (!modList[idx] || modList[idx][1] != 'on') continue;
            var modName = modList[idx][0];
            __dbg('mod-start ' + modName);
            try {
                var modPath = codeLS[modName] ? codeLS[modName] : './mod/' + modName + '/script.js';
                var source = fs.readFileSync(modPath).toString();
                if (vm) runIsolated(modName, modPath, source);
                else { var script = source; eval(script); }
                __dbg('mod-ok ' + modName);
            } catch (e) {
                __dbg('mod-error ' + modName + ': ' + (e && e.stack || e).toString());
                alert('error:mod:' + modName + ':' + e.toString());
            }
        }
        __dbg('=== loader v4 done ===');
    } catch (e) {
        __dbg('loader-error: ' + (e && e.stack || e).toString());
        alert('error:' + e.toString());
    }
})();
/*mod_end*/