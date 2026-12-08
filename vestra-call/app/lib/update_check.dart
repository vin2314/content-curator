import 'update_check_stub.dart'
    if (dart.library.io) 'update_check_io.dart'
    as impl;

import 'package:material_ui/material_ui.dart';

Future<void> offerAppUpdate(BuildContext context) {
  return impl.offerAppUpdate(context);
}
